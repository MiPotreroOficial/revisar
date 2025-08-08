
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

export async function enviarInvitacionEquipo({ equipoId, emailInvitado }) {
  const user = getAuth().currentUser;
  if (!user) throw new Error("Usuario no autenticado");

  const idToken = await user.getIdToken();

  const response = await fetch("https://us-central1-mi-potrero-partidos.cloudfunctions.net/enviarInvitacionEquipo", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${idToken}`
    },
    body: JSON.stringify({
      data: { equipoId, emailInvitado }
    })
  });

  const json = await response.json();

  if (!response.ok) {
    const err = json.error || {};
    const error = new Error(err.message || "Error al llamar función");
    error.code = err.status || "unknown";
    throw error;
  }

  return json.result;
}
