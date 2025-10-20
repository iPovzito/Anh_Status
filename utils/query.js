import Gamedig from "gamedig";

export async function queryServer(ip, port) {
  try {
    const state = await Gamedig.query({
      type: "left4dead2",
      host: ip,
      port: port,
      socketTimeout: 2000
    });
    return {
      online: true,
      name: state.name,
      map: state.map,
      players: state.players.length,
      maxPlayers: state.maxplayers
    };
  } catch (err) {
    return { online: false, error: err.message };
  }
}
