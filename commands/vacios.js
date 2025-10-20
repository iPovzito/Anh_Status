import {
    SlashCommandBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
  } from "discord.js";
  import fs from "fs/promises";
  import path from "path";
  import Gamedig from "gamedig";
  
  const CACHE_TTL = 15000; // 15s cache
  let cache = null;
  let cacheTime = 0;
  
  // 📦 Cargar grupos desde /data/servers/
  async function loadGroups() {
    const dirPath = path.resolve("data/servers");
    const files = await fs.readdir(dirPath);
    const groups = [];
  
    for (const file of files) {
      if (file.endsWith(".json")) {
        const content = JSON.parse(await fs.readFile(path.join(dirPath, file), "utf8"));
        groups.push(content);
      }
    }
    return groups;
  }
  
  // 🔍 Consultar todos los servidores una sola vez
  async function queryAllServers() {
    const groups = await loadGroups();
  
    const results = await Promise.all(
      groups.map(async (group) => {
        const res = await Promise.allSettled(
          group.servers.map((srv) =>
            Gamedig.query({
              type: "left4dead2",
              host: srv.ip,
              port: srv.port,
              socketTimeout: 1500,
              attemptTimeout: 1500,
            }).then((info) => ({ ...srv, info }))
          )
        );
  
        const vacios = res
          .filter((r) => r.status === "fulfilled" && r.value.info.players.length === 0)
          .map((r) => `📍 **${r.value.name}**  •  🌐 \`${r.value.ip}:${r.value.port}\``);
  
        return {
          group: group.group,
          description: group.description,
          vacios,
        };
      })
    );
  
    return results;
  }
  
  // 🔠 Dividir texto largo (para no pasar el límite de Discord)
  function splitText(text, maxLength = 1024) {
    const parts = [];
    let currentPart = "";
    const lines = text.split("\n");
  
    for (const line of lines) {
      // Si agregar esta línea excede el límite
      if ((currentPart + line + "\n").length > maxLength) {
        // Si hay contenido acumulado, guárdalo
        if (currentPart) {
          parts.push(currentPart.trim());
          currentPart = "";
        }
        // Si una sola línea es más larga que maxLength, córtala
        if (line.length > maxLength) {
          parts.push(line.slice(0, maxLength));
        } else {
          currentPart = line + "\n";
        }
      } else {
        currentPart += line + "\n";
      }
    }
  
    // Agregar la última parte si existe
    if (currentPart.trim()) {
      parts.push(currentPart.trim());
    }
  
    return parts.length > 0 ? parts : ["❌ No hay servidores vacíos."];
  }
  
  // 🧠 Comando principal
  export const data = new SlashCommandBuilder()
    .setName("vacios")
    .setDescription("Muestra los servidores vacíos de L4D2 por grupo");
  
  export async function execute(interaction) {
    await interaction.deferReply();
  
    // 🕒 Cache
    const now = Date.now();
    if (!cache || now - cacheTime > CACHE_TTL) {
      cache = await queryAllServers();
      cacheTime = now;
    }
  
    // 📋 Estado actual
    let currentGroupIndex = 0;
    let currentPage = 0;
  
    // 🎨 Generar embed con paginación
    const makeEmbed = (groupIndex, pageIndex) => {
      const group = cache[groupIndex];
      const vaciosText = group.vacios.join("\n") || "❌ No hay servidores vacíos.";
      const chunks = splitText(vaciosText, 1024);
  
      const embed = new EmbedBuilder()
        .setColor(0x00ff99)
        .setTitle(`🌐 ${group.group}`)
        .setDescription(group.description)
        .addFields({
          name: `Servidores vacíos (Página ${pageIndex + 1}/${chunks.length})`,
          value: chunks[pageIndex],
        })
        .setFooter({ text: `Grupo ${groupIndex + 1} de ${cache.length}` });
  
      return embed;
    };
  
    // 🎛️ Botones de navegación
    const makeButtons = (groupIndex, pageIndex) => {
      const groupButtons = new ActionRowBuilder();
      cache.forEach((g, i) => {
        groupButtons.addComponents(
          new ButtonBuilder()
            .setCustomId(`group_${i}`)
            .setLabel(g.group)
            .setStyle(i === groupIndex ? ButtonStyle.Primary : ButtonStyle.Secondary)
        );
      });
  
      const group = cache[groupIndex];
      const vaciosText = group.vacios.join("\n") || "";
      const chunks = splitText(vaciosText, 1024);
  
      const pageButtons = new ActionRowBuilder();
      chunks.forEach((_, i) => {
        pageButtons.addComponents(
          new ButtonBuilder()
            .setCustomId(`page_${i}`)
            .setLabel(`${i + 1}`)
            .setStyle(i === pageIndex ? ButtonStyle.Success : ButtonStyle.Secondary)
        );
      });
  
      return [groupButtons, pageButtons];
    };
  
    // 📤 Enviar mensaje inicial
    let message = await interaction.editReply({
      embeds: [makeEmbed(currentGroupIndex, currentPage)],
      components: makeButtons(currentGroupIndex, currentPage),
    });
  
    // 🎯 Manejar interacción de botones
    const collector = message.createMessageComponentCollector({ time: 30000 }); // ⏳ 30s
  
    collector.on("collect", async (btnInt) => {
      // Solo el usuario que ejecutó el comando puede usarlo
      if (btnInt.user.id !== interaction.user.id) {
        return btnInt.reply({
          content: "⚠️ Solo el usuario que ejecutó el comando puede usar estos botones.",
          ephemeral: true,
        });
      }
  
      // Reiniciar el temporizador
      collector.resetTimer();
  
      if (btnInt.customId.startsWith("group_")) {
        currentGroupIndex = parseInt(btnInt.customId.split("_")[1]);
        currentPage = 0;
      } else if (btnInt.customId.startsWith("page_")) {
        currentPage = parseInt(btnInt.customId.split("_")[1]);
      }
  
      await btnInt.update({
        embeds: [makeEmbed(currentGroupIndex, currentPage)],
        components: makeButtons(currentGroupIndex, currentPage),
      });
    });
  
    collector.on("end", async () => {
      try {
        await message.edit({
          components: [],
          embeds: [
            makeEmbed(currentGroupIndex, currentPage).setFooter({
              text: "⏰ Los botones expiraron. Usa /vacios nuevamente para actualizar.",
            }),
          ],
        });
      } catch (err) {
        console.error("Error al finalizar collector:", err);
      }
    });
  }