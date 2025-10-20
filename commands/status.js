import { SlashCommandBuilder, EmbedBuilder } from "discord.js";
import { queryServer } from "../utils/query.js";

export const data = new SlashCommandBuilder()
  .setName("status")
  .setDescription("Muestra el estado de un servidor L4D2")
  .addStringOption(option =>
    option
      .setName("ipport")
      .setDescription("Ejemplo: 190.235.236.251:27017")
      .setRequired(true)
  );

export async function execute(interaction) {
  const ipPort = interaction.options.getString("ipport");
  const [ip, port] = ipPort.split(":");
  
  await interaction.deferReply();

  const info = await queryServer(ip, parseInt(port));

  if (!info.online) {
    return interaction.editReply({
      embeds: [
        new EmbedBuilder()
          .setColor(0xff0000)
          .setTitle("❌ Servidor Offline")
          .setDescription(`El servidor \`${ipPort}\` no está disponible.`)
          .setTimestamp()
      ]
    });
  }

  const embed = new EmbedBuilder()
    .setColor(0x00ff99)
    .setTitle("✅ Servidor Online")
    .addFields(
      {
        name: "📍 Nombre del Servidor",
        value: `**${info.name}**`,
        inline: false
      },
      {
        name: "🌐 Dirección",
        value: `\`${ipPort}\``,
        inline: true
      },
      {
        name: "👥 Jugadores",
        value: `**${info.players}/${info.maxPlayers}**`,
        inline: true
      },
      {
        name: "🎮 Modo de Juego",
        value: info.gameMode || "Desconocido",
        inline: true
      },
      {
        name: "🗺️ Mapa Actual",
        value: info.map || "Desconocido",
        inline: true
      }
    )
    .setFooter({ text: "Left 4 Dead 2" })
    .setTimestamp();

  // Si hay jugadores conectados, mostrar la lista
  if (info.playerList && info.playerList.length > 0) {
    const playerNames = info.playerList
      .map((p, i) => `${i + 1}. ${p.name || "Jugador Desconocido"}`)
      .join("\n");
    
    embed.addFields({
      name: "👤 Jugadores Conectados",
      value: playerNames.slice(0, 1024), // Límite de Discord
      inline: false
    });
  }

  return interaction.editReply({ embeds: [embed] });
}