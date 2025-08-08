// Importaciones Firebase
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.8.0/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/11.8.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  query,
  where,
  updateDoc,
  doc,
  setDoc,
  getDoc,
  arrayUnion,
  deleteDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/11.8.0/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/11.8.0/firebase-functions.js";


// Config y init Firebase (Tus credenciales reales de Firebase ya deben estar aquí)
const firebaseConfig = {
  apiKey: "AIzaSyBRo2ZoKk-XbgPkNl1BOtRcGhSB4JEuocM",
  authDomain: "mi-potrero-partidos.firebaseapp.com",
  projectId: "mi-potrero-partidos",
  storageBucket: "mi-potrero-partidos.firebasestorage.app",
  messagingSenderId: "555922222113",
  appId: "1:555922222113:web:dd2f79d5e20f0d96cac760",
  measurementId: "G-7LBJ29RXKM"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const partidosCol = collection(db, "partidos");
const usuariosCol = collection(db, "usuarios");
const equiposCol = collection(db, "equipos");
const invitacionesCol = collection(db, "invitaciones");

// --- Variables para SPA (GLOBALES) ---
const allSections = document.querySelectorAll('section.content-section');
const cuentaSection = document.getElementById('cuenta-section');
const notificationCountSpan = document.getElementById('notification-count');
let unsubscribeInvitationsListener = null;

const functions = getFunctions(app, "us-central1");

console.log("APP: app.js cargado. Iniciando aplicación.");

// --- 1. FUNCIONES DE UTILIDAD BÁSICAS ---
function mostrarMensaje(mensaje, tipo = "exito", targetDivId = "global-mensaje") {
  const mensajeDiv = document.getElementById(targetDivId);
  if (mensajeDiv) {
    mensajeDiv.textContent = mensaje;
    mensajeDiv.className = `mensaje ${tipo}`;
    setTimeout(() => {
      mensajeDiv.textContent = "";
      mensajeDiv.className = "mensaje";
    }, 3000);
  }
}

function hideAllSections() {
  allSections.forEach(section => {
    section.classList.add('hidden');
    section.classList.remove('active-section');
  });
}

function showSection(sectionId) {
  let section = document.getElementById(sectionId);
  if (!section) {
    section = document.getElementById(sectionId + '-section');
    if (!section) {
      console.error("APP: showSection: Elemento con ID", sectionId, "ni", sectionId + '-section', "encontrado en el DOM.");
      return;
    } else {
      sectionId = sectionId + '-section';
    }
  }
  hideAllSections();
  const sectionToShow = document.getElementById(sectionId);
  sectionToShow.classList.remove('hidden');
  sectionToShow.classList.add('active-section');
}

function navigateTo(sectionId) {
  window.location.hash = sectionId;
  showSection(sectionId);
}

document.querySelectorAll('nav a.nav-link').forEach(link => {
  link.addEventListener('click', e => {
    e.preventDefault();
    const href = link.getAttribute('href');
    const section = href.substring(1);
    navigateTo(section);
  });
});

window.addEventListener('DOMContentLoaded', () => {
  const hash = window.location.hash.substring(1);
  if (hash) {
    navigateTo(hash);
  } else {
    navigateTo('explorar');
  }
});


// --- 2. TODAS LAS DEMÁS FUNCIONES AUXILIARES ---

async function getUserNameByEmail(userEmail) {
    if (!userEmail) return "Desconocido";
    try {
        const q = query(usuariosCol, where("email", "==", userEmail));
        const querySnapshot = await getDocs(q);
        if (!querySnapshot.empty) {
            return querySnapshot.docs[0].data().nombreOriginal || querySnapshot.docs[0].data().nombre || userEmail;
        }
    } catch (error) {
        console.error("FUNC: Error al obtener nombre por email:", error);
    }
    return userEmail;
}

async function getTeamNameById(teamId) {
    if (!teamId) return "Equipo Desconocido";
    try {
        const teamDocRef = doc(db, "equipos", teamId);
        const teamDocSnap = await getDoc(teamDocRef);
        if (teamDocSnap.exists()) {
            return teamDocSnap.data().nombre;
        }
    } catch (error) {
        console.error("FUNC: Error al obtener nombre de equipo por ID:", error);
    }
    return "Equipo Desconocido";
}

async function createTeam() {
    const user = auth.currentUser;
    if (!user) {
        mostrarMensaje("Debes iniciar sesión para crear un equipo.", "error", "global-mensaje");
        return;
    }
    const teamName = document.getElementById('new-team-name').value.trim();
    if (!teamName) {
        mostrarMensaje("Por favor, introduce un nombre para tu equipo.", "error", "global-mensaje");
        return;
    }

    const qEquipoExistente = query(equiposCol, where("nombre", "==", teamName));
    try {
        const snapshotEquipoExistente = await getDocs(qEquipoExistente);
        if (!snapshotEquipoExistente.empty) {
            mostrarMensaje("Ya existe un equipo con este nombre. Por favor, elige otro.", "error", "global-mensaje");
            return;
        }
    } catch (error) {
        console.error("FUNC: Error al verificar unicidad de nombre de equipo:", error);
        mostrarMensaje("Error al verificar nombre de equipo. Intenta de nuevo.", "error", "global-mensaje");
        return;
    }

    const userDocRef = doc(db, "usuarios", user.uid);
    const userDocSnap = await getDoc(userDocRef);
    if (userDocSnap.exists() && userDocSnap.data().esCapitan) {
        mostrarMensaje("Ya eres capitán de un equipo. No puedes crear otro.", "error", "global-mensaje");
        return;
    }
    if (!user.displayName) {
        mostrarMensaje("Por favor, establece tu nombre de jugador en tu perfil antes de crear un equipo.", "error", "global-mensaje");
        return;
    }

    try {
        const newTeamRef = await addDoc(equiposCol, {
            nombre: teamName,
            capitanUid: user.uid,
            capitanEmail: user.email,
            capitanNombre: user.displayName,
            jugadoresUids: [user.uid],
            jugadoresNombres: [user.displayName]
        });

        await updateDoc(userDocRef, {
            esCapitan: true,
            equipoCapitaneadoId: newTeamRef.id
        });

        mostrarMensaje(`Equipo "${teamName}" creado exitosamente!`, "exito", "global-mensaje");
        displayUserProfile(user);
    } catch (error) {
        console.error("FUNC: Error al crear equipo:", error);
        mostrarMensaje("Error al crear equipo: " + error.message, "error", "global-mensaje");
    }
}

async function searchAndAddPlayer(teamId) {
    const playerName = document.getElementById('search-player-name').value.trim();
    if (!playerName) {
        mostrarMensaje("Por favor, introduce el nombre del jugador a invitar.", "error", "player-search-results");
        return;
    }

    const currentUser = auth.currentUser;
    if (!currentUser) {
        mostrarMensaje("Debes iniciar sesión para invitar a jugadores.", "error", "global-mensaje");
        navigateTo('cuenta');
        return;
    }

    const q = query(usuariosCol, where("nombreOriginal", "==", playerName));
    try {
        const snapshot = await getDocs(q);
        if (snapshot.empty) {
            mostrarMensaje("Jugador no encontrado.", "error", "player-search-results");
            return;
        }
        const playerDoc = snapshot.docs[0];
        const playerId = playerDoc.id;
        const playerEmail = playerDoc.data().email;

        const teamRef = doc(db, 'equipos', teamId);
        const teamSnap = await getDoc(teamRef);
        if (!teamSnap.exists() || teamSnap.data().jugadoresUids.includes(playerId)) {
            mostrarMensaje("Este jugador ya está en tu equipo.", "info", "player-search-results");
            return;
        }
        
        const idToken = await currentUser.getIdToken(true);

        const response = await fetch("https://us-central1-mi-potrero-partidos.cloudfunctions.net/enviarInvitacionEquipo", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${idToken}`
            },
            body: JSON.stringify({
                data: {
                    equipoId: teamId,
                    emailInvitado: playerEmail
                }
            })
        });

        const json = await response.json();

        if (!response.ok) {
            const err = json.error || {};
            const error = new Error(err.message || "Error al llamar función");
            error.code = err.status || "unknown";
            throw error;
        }
        
        mostrarMensaje(`Invitación enviada a ${playerName}.`, "exito", "player-search-results");
        document.getElementById('search-player-name').value = '';
    } catch (error) {
        console.error("❌ Error al enviar invitación:", error);
        mostrarMensaje(`Error al enviar invitación: ${error.message}`, "error", "player-search-results");
    }
}

async function deleteTeam(teamId, captainUid) {
    const user = auth.currentUser;
    if (!user || user.uid !== captainUid) {
        mostrarMensaje("No tienes permiso para eliminar este equipo.", "error", "global-mensaje");
        return;
    }

    if (!confirm("¿Estás seguro de que quieres eliminar tu equipo? Esta acción es irreversible.")) {
      return;
    }
    try {
        const teamRef = doc(db, "equipos", teamId);
        const teamSnap = await getDoc(teamRef);
        if (!teamSnap.exists() || teamSnap.data().capitanUid !== user.uid) {
            mostrarMensaje("No tienes permiso para eliminar este equipo.", "error", "global-mensaje");
            return;
        }

        await updateDoc(doc(db, "usuarios", user.uid), {
            esCapitan: false,
            equipoCapitaneadoId: null
        });

        await deleteDoc(teamRef);

        mostrarMensaje("Equipo eliminado exitosamente.", "exito", "global-mensaje");
        displayUserProfile(user);
    } catch (error) {
        console.error("FUNC: Error al eliminar equipo:", error);
        mostrarMensaje("Error al eliminar equipo: " + error.message, "error", "global-mensaje");
    }
}

async function setupInvitationsListener(userUid) {
    const invitacionesListDiv = document.getElementById('invitaciones-list');
    
    if (unsubscribeInvitationsListener) {
        unsubscribeInvitationsListener();
    }

    if (!invitacionesListDiv) {
        return;
    }

    const q = query(
        invitacionesCol,
        where("invitadoUid", "==", userUid),
        where("estado", "==", "pendiente"),
    );

    unsubscribeInvitationsListener = onSnapshot(q, (snapshot) => {
        let invitacionesPendientesCount = 0;
        let html = '';
        if (snapshot.empty) {
            html = '<p>No tienes invitaciones pendientes.</p>';
        } else {
            snapshot.forEach(doc => {
                invitacionesPendientesCount++;
                const invitacion = doc.data();
                const invitacionId = doc.id;
                html += `
                    <div class="invitacion-card" style="border: 1px solid #ccc; padding: 15px; margin-bottom: 10px; border-radius: 8px;">
                        <p>Te han invitado a unirte al equipo <strong>${invitacion.equipoNombre}</strong> (Capitán: ${invitacion.capitanNombre}).</p>
                        <button class="btn-aceptar-invitacion" data-invitacion-id="${invitacionId}" data-equipo-id="${invitacion.equipoId}" data-equipo-nombre="${invitacion.equipoNombre}">Aceptar</button>
                        <button class="btn-rechazar-invitacion" data-invitacion-id="${invitacionId}">Rechazar</button>
                    </div>
                `;
            });
        }
        invitacionesListDiv.innerHTML = html;

        if (notificationCountSpan) {
            if (invitacionesPendientesCount > 0) {
                notificationCountSpan.textContent = invitacionesPendientesCount;
                notificationCountSpan.style.display = 'inline-block';
            } else {
                notificationCountSpan.textContent = '';
                notificationCountSpan.style.display = 'none';
            }
        }
        
        invitacionesListDiv.querySelectorAll('.btn-aceptar-invitacion').forEach(button => {
            button.addEventListener('click', aceptarInvitacion);
        });
        invitacionesListDiv.querySelectorAll('.btn-rechazar-invitacion').forEach(button => {
            button.addEventListener('click', rechazarInvitacion);
        });
    }, (error) => {
        console.error("FUNC: Error al escuchar invitaciones:", error);
        mostrarMensaje("Error al cargar invitaciones.", "error", "notificaciones-list");
    });
}

async function aceptarInvitacion(event) {
    const invitacionId = event.target.dataset.invitacionId;
    const equipoId = event.target.dataset.equipoId;
    const equipoNombre = event.target.dataset.equipoNombre;
    const user = auth.currentUser;

    if (!user) {
        mostrarMensaje("Debes iniciar sesión para aceptar invitaciones.", "error", "global-mensaje");
        return;
    }

    try {
        const invitacionRef = doc(db, "invitaciones", invitacionId);
        const invitacionSnap = await getDoc(invitacionRef);
        if (!invitacionSnap.exists() || invitacionSnap.data().estado !== "pendiente") {
            mostrarMensaje("La invitación ya no es válida o fue procesada.", "info", "global-mensaje");
            if (user && user.uid) setupInvitationsListener(user.uid);
            return;
        }

        const userDocRef = doc(db, "usuarios", user.uid);
        const userDocSnap = await getDoc(userDocRef);
        if (!userDocSnap.exists()) {
            mostrarMensaje("Error: Tu perfil de usuario no se encontró.", "error", "global-mensaje");
            return;
        }
        const userData = userDocSnap.data();
        const userNameOriginal = userData.nombreOriginal || userData.nombre || user.email;

        await updateDoc(invitacionRef, { estado: "aceptada" });

        const equipoRef = doc(db, "equipos", equipoId);
        await updateDoc(equipoRef, {
            jugadoresUids: arrayUnion(user.uid),
            jugadoresNombres: arrayUnion(userNameOriginal)
        });

        mostrarMensaje(`¡Has aceptado la invitación y te has unido a ${equipoNombre}!`, "exito", "global-mensaje");
        navigateTo('cuenta');
    } catch (error) {
        console.error("FUNC: Error al aceptar invitación:", error);
        mostrarMensaje("Error al aceptar invitación: " + error.message, "error", "global-mensaje");
    }
}

async function rechazarInvitacion(event) {
    const invitacionId = event.target.dataset.invitacionId;
    const user = auth.currentUser;

    if (!user) {
        mostrarMensaje("Debes iniciar sesión para rechazar invitaciones.", "error", "global-mensaje");
        return;
    }

    try {
        const invitacionRef = doc(db, "invitaciones", invitacionId);
        await updateDoc(invitacionRef, { estado: "rechazada" });

        mostrarMensaje("Has rechazado la invitación.", "info", "global-mensaje");
    } catch (error) {
        console.error("FUNC: Error al rechazar invitación:", error);
        mostrarMensaje("Error al rechazar invitación: " + error.message, "error", "global-mensaje");
    }
}

async function populateCrearPartidoSelects() {
    const crearPartidoConEquipoSelect = document.getElementById('crearPartidoConEquipo');
    if (!crearPartidoConEquipoSelect) return;

    crearPartidoConEquipoSelect.innerHTML = '<option value="">Selecciona tu equipo</option>';

    try {
        const user = auth.currentUser;
        if (!user) {
            crearPartidoConEquipoSelect.innerHTML = '<option value="">Inicia sesión para ver equipos</option>';
            return;
        }

        const qJugadorEnEquipos = query(equiposCol, where("jugadoresUids", "array-contains", user.uid));
        const jugadorEquiposSnap = await getDocs(qJugadorEnEquipos);
        
        let misEquiposDisponibles = [];
        jugadorEquiposSnap.forEach(doc => {
            misEquiposDisponibles.push({ id: doc.id, nombre: doc.data().nombre });
        });

        if (misEquiposDisponibles.length === 0) {
            crearPartidoConEquipoSelect.innerHTML = '<option value="">No estás en ningún equipo</option>';
        } else {
            for (const equipo of misEquiposDisponibles) {
                const option = document.createElement('option');
                option.value = equipo.id;
                option.textContent = equipo.nombre;
                crearPartidoConEquipoSelect.appendChild(option);
            }
        }

    } catch (error) {
        console.error("FUNC: Error al cargar selects de creación de partido:", error);
        mostrarMensaje("Error al cargar opciones de equipos: " + error.message, "error", "global-mensaje");
    }
}

async function cargarPartidos() {
  const lista = document.getElementById("lista-partidos");
  if (!lista) return;
  lista.innerHTML = "";

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  try {
    const snapshot = await getDocs(partidosCol);
    if (snapshot.empty) {
      lista.innerHTML = "<p>No hay partidos disponibles en este momento.</p>";
      return;
    }
    for (const docSnapshot of snapshot.docs) {
      const p = docSnapshot.data();
      const partidoId = docSnapshot.id;

      const fechaPartido = new Date(p.fecha);
      if (fechaPartido < hoy) continue;

      const equipo1Nombre = await getTeamNameById(p.equipo1Id);
      const equipo2Nombre = p.equipo2Id ? await getTeamNameById(p.equipo2Id) : "Vacante";

      const div = document.createElement("div");
      div.className = "partido";
      const fechaFormateada = fechaPartido.toLocaleString();
      
      const jugadoresConfirmados1 = p.jugadoresEquipo1Nombres || [];
      const jugadoresReserva1 = p.jugadoresEquipo1ReservaNombres || [];
      const jugadoresConfirmados2 = p.jugadoresEquipo2Nombres || [];
      const jugadoresReserva2 = p.jugadoresEquipo2ReservaNombres || [];

      div.innerHTML = `
        <h3>${p.lugar}</h3>
        <p class="fecha-partido"><strong>Fecha:</strong> ${fechaFormateada}</p>
        <p><strong>Tipo:</strong> ${p.tipoFutbol} (${p.cupos} jugadores por equipo)</p>
        <p><strong>Equipos:</strong> ${equipo1Nombre} vs ${equipo2Nombre}</p>
        
        <h4 style="margin-top: 10px; margin-bottom: 5px;">Jugadores:</h4>
        <div class="team-players-summary" style="display: flex; gap: 20px; flex-wrap: wrap;">
            <div style="flex: 1; min-width: 150px;">
                <strong>${equipo1Nombre}:</strong><br>
                ${jugadoresConfirmados1.length > 0 ? `Titulares (${jugadoresConfirmados1.length}): ${jugadoresConfirmados1.join(', ')}` : 'Sin titulares'}
                ${jugadoresReserva1.length > 0 ? `<br>Reserva (${jugadoresReserva1.length}): ${jugadoresReserva1.join(', ')}` : ''}
            </div>
            ${p.equipo2Id ? `
            <div style="flex: 1; min-width: 150px;">
                <strong>${equipo2Nombre}:</strong><br>
                ${jugadoresConfirmados2.length > 0 ? `Titulares (${jugadoresConfirmados2.length}): ${jugadoresConfirmados2.join(', ')}` : 'Sin titulares'}
                ${jugadoresReserva2.length > 0 ? `<br>Reserva (${jugadoresReserva2.length}): ${jugadoresReserva2.join(', ')}` : ''}
            </div>
            ` : ''}
        </div>
      `;

      if (auth.currentUser) {
        const userDocRef = doc(db, "usuarios", auth.currentUser.uid);
        const userDocSnap = await getDoc(userDocRef);
        const userDocData = userDocSnap.data();

        let currentUserTeamsIds = [];
        const qUserTeams = query(equiposCol, where("jugadoresUids", "array-contains", auth.currentUser.uid));
        const userTeamsSnap = await getDocs(qUserTeams);
        userTeamsSnap.forEach(teamDoc => currentUserTeamsIds.push(teamDoc.id));

        const isUserInEquipo1 = currentUserTeamsIds.includes(p.equipo1Id);
        const isUserInEquipo2 = p.equipo2Id && currentUserTeamsIds.includes(p.equipo2Id);

        if (userDocData && userDocData.esCapitan && userDocData.equipoCapitaneadoId) {
            const miEquipoId = userDocData.equipoCapitaneadoId;

            if (p.equipo1Id === miEquipoId) {
                div.innerHTML += `<span style="color: blue;">(Tu equipo lo creó)</span>`;
            } 
            else if (p.equipo2Id === miEquipoId) {
                div.innerHTML += `<span style="color: green;">(Tu equipo ya está inscrito)</span>`;
            }
            else if (!p.equipo2Id) {
                const btn = document.createElement("button");
                btn.textContent = "Unirse (como Equipo 2)";
                btn.onclick = () => unirseAPartido(partidoId, p, miEquipoId, userDocData.nombreOriginal); 
                div.appendChild(btn);
            } else {
                div.innerHTML += `<span style="color: orange;">(Partido con dos equipos)</span>`;
            }
        } else {
            if (isUserInEquipo1 || isUserInEquipo2) {
                div.innerHTML += `<span style="color: purple;">(Tu equipo participa en este partido)</span>`;
            } else {
                div.innerHTML += `<span style="color: gray;">(Debes ser capitán de un equipo para unirte como Equipo 2)</span>`;
            }
        }
      }
      lista.appendChild(div);
    }
  } catch (e) {
    console.error("FUNC: Error al cargar partidos:", e);
    mostrarMensaje("Error al cargar partidos: " + e.message, "error", "global-mensaje");
  }
}

async function crearPartido() {
  const crearPartidoConEquipoId = document.getElementById('crearPartidoConEquipo').value;
  const lugarInput = document.getElementById("lugar");
  const lugar = lugarInput.value.trim();
  const fechaInput = document.getElementById("fecha").value;
  const tipoFutbol = document.getElementById('tipoFutbol').value;
  const currentUser = auth.currentUser;

  if (!crearPartidoConEquipoId || !lugar || !fechaInput || !tipoFutbol) {
    mostrarMensaje("Por favor, completa todos los campos obligatorios.", "error", "mensaje-crear");
    return;
  }
  if (!currentUser) {
      mostrarMensaje("Debes iniciar sesión para crear un partido.", "error", "mensaje-crear");
      return;
  }

  const equipoCreadorRef = doc(db, "equipos", crearPartidoConEquipoId);
  try {
      const equipoCreadorSnap = await getDoc(equipoCreadorRef);
      if (!equipoCreadorSnap.exists()) {
          mostrarMensaje("Error: El equipo seleccionado para crear el partido no es válido.", "error", "mensaje-crear");
          return;
      }
      const equipoCreadorData = equipoCreadorSnap.data();

      if (!equipoCreadorData.jugadoresUids.includes(currentUser.uid)) {
          mostrarMensaje("No eres parte del equipo seleccionado para crear el partido.", "error", "mensaje-crear");
          return;
      }

      let cuposPorEquipo = 0;
      switch(tipoFutbol) {
          case "Futbol 5": cuposPorEquipo = 5; break;
          case "Futbol 7": cuposPorEquipo = 7; break;
          default:
              mostrarMensaje("Tipo de fútbol no válido.", "error", "mensaje-crear");
              return;
      }

      const fechaSeleccionada = new Date(fechaInput);
      const hoy = new Date();
      hoy.setHours(0, 0, 0, 0); 
      fechaSeleccionada.setHours(0, 0, 0, 0); 

      if (fechaSeleccionada < hoy) {
        mostrarMensaje("No puedes crear partidos en fechas pasadas.", "error", "mensaje-crear");
        return;
      }

      const maxFecha = new Date();
      maxFecha.setDate(hoy.getDate() + 30);
      maxFecha.setHours(23, 59, 59, 999);

      if (fechaSeleccionada > maxFecha) {
        mostrarMensaje("No puedes crear partidos con más de 30 días de anticipación.", "error", "mensaje-crear");
        return;
      }
      
      const jugadoresEquipoCreadorUids = equipoCreadorData.jugadoresUids || [];
      const jugadoresEquipoCreadorNombres = equipoCreadorData.jugadoresNombres || [];

      const maxJugadoresConfirmados = cuposPorEquipo;
      const maxJugadoresConReserva = tipoFutbol === "Futbol 5" ? 7 : 9;
      let jugadoresConfirmadosEquipo1 = [];
      let jugadoresReservaEquipo1 = [];
      for (let i = 0; i < jugadoresEquipoCreadorUids.length; i++) {
        if (i < maxJugadoresConfirmados) {
            jugadoresConfirmadosEquipo1.push({ uid: jugadoresEquipoCreadorUids[i], nombre: jugadoresEquipoCreadorNombres[i] });
        } else if (jugadoresReservaEquipo1.length < (maxJugadoresConReserva - maxJugadoresConfirmados)) {
            jugadoresReservaEquipo1.push({ uid: jugadoresEquipoCreadorUids[i], nombre: jugadoresEquipoCreadorNombres[i] });
        } else {
            break;
        }
      }

      if (jugadoresConfirmadosEquipo1.length < maxJugadoresConfirmados) {
          mostrarMensaje(`Tu equipo (${equipoCreadorData.nombre}) tiene ${jugadoresConfirmadosEquipo1.length} jugadores. Necesita al menos ${maxJugadoresConfirmados} para crear este partido de ${tipoFutbol}.`, "error", "mensaje-crear");
          return;
      }
      
      const partido = {
        lugar: lugar,
        fecha: fechaInput,
        tipoFutbol: tipoFutbol,
        cupos: cuposPorEquipo,
        creadorUid: currentUser.uid,
        creadorEmail: currentUser.email,
        equipo1Id: crearPartidoConEquipoId,
        equipo1Nombre: equipoCreadorData.nombre,
        equipo2Id: null,
        equipo2Nombre: null,
        jugadoresEquipo1Uids: jugadoresConfirmadosEquipo1.map(j => j.uid),
        jugadoresEquipo1Nombres: jugadoresConfirmadosEquipo1.map(j => j.nombre),
        jugadoresEquipo1ReservaUids: jugadoresReservaEquipo1.map(j => j.uid),
        jugadoresEquipo1ReservaNombres: jugadoresReservaEquipo1.map(j => j.nombre),
        jugadoresEquipo2Uids: [],
        jugadoresEquipo2Nombres: [],
        jugadoresEquipo2ReservaUids: [],
        jugadoresEquipo2ReservaNombres: []
      };
      
      await addDoc(partidosCol, partido);
      mostrarMensaje("¡Partido creado exitosamente!", "exito", "global-mensaje");
      document.getElementById('crearPartidoConEquipo').value = '';
      document.getElementById("lugar").value = '';
      document.getElementById("fecha").value = '';
      document.getElementById('tipoFutbol').value = '';
      navigateTo('partidos');
  } catch (e) {
      console.error("FUNC: Error al crear partido:", e);
      mostrarMensaje("Error al crear partido: " + e.message, "error", "mensaje-crear");
  }
}

async function cargarMisPartidos() {
  const cont = document.getElementById("mis-partidos");
  if (!cont) return;
  cont.innerHTML = "";
  const currentUser = auth.currentUser;
  if (!currentUser) {
    cont.innerHTML = "<p>Inicia sesión para ver tus partidos.</p>";
    return;
  }
  try {
    const userDocRef = doc(db, "usuarios", currentUser.uid);
    const userDocSnap = await getDoc(userDocRef);
    if (!userDocSnap.exists()) {
      cont.innerHTML = "<p>Tu perfil de usuario no se encontró. Por favor, contacta a soporte.</p>";
      return;
    }
    let misEquiposIds = [];
    const qJugadorEnEquipos = query(equiposCol, where("jugadoresUids", "array-contains", currentUser.uid));
    const jugadorEquiposSnap = await getDocs(qJugadorEnEquipos);
    jugadorEquiposSnap.forEach(doc => {
      misEquiposIds.push(doc.id);
    });
    if (misEquiposIds.length === 0) {
      cont.innerHTML = "<p>No estás inscrito en ningún equipo. ¡Crea o únete a uno para ver tus partidos!</p>";
      return;
    }
    const qPartidosEquipo1 = query(partidosCol, where("equipo1Id", "in", misEquiposIds));
    const snapshotEquipo1 = await getDocs(qPartidosEquipo1);
    const qPartidosEquipo2 = query(partidosCol, where("equipo2Id", "in", misEquiposIds));
    const snapshotEquipo2 = await getDocs(qPartidosEquipo2);
    const allMyMatches = new Map();
    snapshotEquipo1.forEach(doc => allMyMatches.set(doc.id, { id: doc.id, data: doc.data() }));
    snapshotEquipo2.forEach(doc => allMyMatches.set(doc.id, { id: doc.id, data: doc.data() }));
    if (allMyMatches.size === 0) {
      cont.innerHTML = "<p>Aún no has creado ni te has unido a ningún partido con tu(s) equipo(s).</p>";
      return;
    }
    for (const [partidoId, docObj] of allMyMatches.entries()) {
      const p = docObj.data;
      const div = document.createElement("div");
      const fechaFormateada = new Date(p.fecha).toLocaleString();
      const equipo1Nombre = await getTeamNameById(p.equipo1Id);
      const equipo2Nombre = p.equipo2Id ? await getTeamNameById(p.equipo2Id) : "Vacante";
      let estado = "";
      if (misEquiposIds.includes(p.equipo1Id) && misEquiposIds.includes(p.equipo2Id)) {
        estado = "(Tu(s) equipo(s) juegan este partido)";
      } else if (misEquiposIds.includes(p.equipo1Id)) {
        estado = "(Tu equipo es Equipo 1)";
      } else if (misEquiposIds.includes(p.equipo2Id)) {
        estado = "(Tu equipo es Equipo 2)";
      }
      const jugadoresConfirmados1 = p.jugadoresEquipo1Nombres || [];
      const jugadoresReserva1 = p.jugadoresEquipo1ReservaNombres || [];
      const jugadoresConfirmados2 = p.jugadoresEquipo2Nombres || [];
      const jugadoresReserva2 = p.jugadoresEquipo2ReservaNombres || [];
      div.className = "partido";
      div.innerHTML = `
        <h3>${p.lugar}</h3>
        <p class="fecha-partido"><strong>Fecha:</strong> ${fechaFormateada}</p>
        <p><strong>Tipo:</strong> ${p.tipoFutbol} (${p.cupos} jugadores por equipo)</p>
        <p><strong>Equipos:</strong> ${equipo1Nombre} vs ${equipo2Nombre} ${estado}</p>
        <h4 style="margin-top: 10px; margin-bottom: 5px;">Jugadores:</h4>
        <div class="team-players-summary" style="display: flex; gap: 20px; flex-wrap: wrap;">
            <div style="flex: 1; min-width: 150px;">
                <strong>${equipo1Nombre}:</strong><br>
                ${jugadoresConfirmados1.length > 0 ? `Titulares (${jugadoresConfirmados1.length}): ${jugadoresConfirmados1.join(', ')}` : 'Sin titulares'}
                ${jugadoresReserva1.length > 0 ? `<br>Reserva (${jugadoresReserva1.length}): ${jugadoresReserva1.join(', ')}` : ''}
            </div>
            ${p.equipo2Id ? `
            <div style="flex: 1; min-width: 150px;">
                <strong>${equipo2Nombre}:</strong><br>
                ${jugadoresConfirmados2.length > 0 ? `Titulares (${jugadoresConfirmados2.length}): ${jugadoresConfirmados2.join(', ')}` : 'Sin titulares'}
                ${jugadoresReserva2.length > 0 ? `<br>Reserva (${jugadoresReserva2.length}): ${jugadoresReserva2.join(', ')}` : ''}
            </div>
            ` : ''}
        </div>
      `;
      cont.appendChild(div);
    }
  } catch (e) {
    console.error("FUNC: Error al cargar mis partidos:", e);
    mostrarMensaje("Error al cargar mis partidos: " + e.message, "error", "global-mensaje");
  }
}

window.unirseAPartido = async function(partidoId, partidoData, miEquipoId, miEquipoNombre) {
    const currentUser = auth.currentUser;
    if (!currentUser) {
        mostrarMensaje("Debes iniciar sesión para unirte a un partido.", "error", "global-mensaje");
        navigateTo('cuenta');
        return;
    }
    const userDocRef = doc(db, "usuarios", currentUser.uid);
    const userDocSnap = await getDoc(userDocRef);
    if (!userDocSnap.exists() || !userDocSnap.data().esCapitan || userDocSnap.data().equipoCapitaneadoId !== miEquipoId) {
        mostrarMensaje("Solo los capitanes pueden unir su equipo a un partido.", "error", "global-mensaje");
        return;
    }
    if (partidoData.equipo2Id) {
        mostrarMensaje("Este partido ya tiene un equipo rival.", "info", "global-mensaje");
        cargarPartidos();
        return;
    }
    if (partidoData.equipo1Id === miEquipoId) {
        mostrarMensaje("No puedes unirte a tu propio partido como rival.", "info", "global-mensaje");
        return;
    }
    const partidoRef = doc(db, "partidos", partidoId);
    try {
        const equipoRef = doc(db, "equipos", miEquipoId);
        const equipoSnap = await getDoc(equipoRef);
        if (!equipoSnap.exists()) {
            mostrarMensaje("Error: El equipo seleccionado no es válido.", "error", "global-mensaje");
            return;
        }
        const equipoData = equipoSnap.data();

        let cuposPorEquipo = partidoData.cupos || 5; 
        const maxJugadoresConfirmados = cuposPorEquipo;
        const maxJugadoresConReserva = partidoData.tipoFutbol === "Futbol 5" ? 7 : 9;

        if (equipoData.jugadoresUids.length < maxJugadoresConfirmados) {
            mostrarMensaje(`Tu equipo (${miEquipoNombre}) tiene ${equipoData.jugadoresUids.length} jugadores. Necesita al menos ${maxJugadoresConfirmados} para unirse a este partido.`, "error", "global-mensaje");
            return;
        }

        let jugadoresConfirmados = [];
        let jugadoresReserva = [];
        for (let i = 0; i < equipoData.jugadoresUids.length; i++) {
            if (i < maxJugadoresConfirmados) {
                jugadoresConfirmados.push(equipoData.jugadoresUids[i]);
            } else if (jugadoresReserva.length < (maxJugadoresConReserva - maxJugadoresConfirmados)) {
                jugadoresReserva.push(equipoData.jugadoresUids[i]);
            } else {
                break;
            }
        }
        
        await updateDoc(partidoRef, {
            equipo2Id: miEquipoId,
            equipo2Nombre: miEquipoNombre,
            jugadoresEquipo2Uids: jugadoresConfirmados,
            jugadoresEquipo2Nombres: equipoData.jugadoresNombres.slice(0, maxJugadoresConfirmados),
            jugadoresEquipo2ReservaUids: jugadoresReserva,
            jugadoresEquipo2ReservaNombres: equipoData.jugadoresNombres.slice(maxJugadoresConfirmados, maxJugadoresConReserva)
        });
        
        mostrarMensaje(`¡Te has unido exitosamente al partido como rival!`, "exito", "global-mensaje");
        cargarPartidos();
    } catch (e) {
        console.error("FUNC: Error al unirse a partido:", e);
        mostrarMensaje("Error al unirse a partido: " + e.message, "error", "global-mensaje");
    }
}


// --- 3. LÓGICA DE NAVEGACIÓN Y AUTENTICACIÓN ---

function renderAuthForm(isLogin = false) {
    if (!cuentaSection) {
      return;
    }
    cuentaSection.innerHTML = `
      <h2>${isLogin ? 'Iniciar Sesión' : 'Registrarse'}</h2>
      <form id="${isLogin ? 'login-form' : 'register-form'}">
        <input type="email" id="auth-email" placeholder="Email" required>
        <input type="password" id="auth-password" placeholder="Contraseña" required>
        ${!isLogin ? '<input type="text" id="auth-nombre" placeholder="Tu Nombre de Jugador" required>' : ''}
        <p>${isLogin ? '¿No tienes una cuenta? <a href="#" id="toggle-register">Registrarse.</a>' : '¿Ya tienes una cuenta? <a href="#" id="toggle-login">Iniciar Sesión.</a>'}</p>
        <span class="material-symbols-outlined form-icon">stadium</span>
        <button type="submit">${isLogin ? 'Iniciar Sesión' : 'Registrarse'}</button>
      </form>
    `;
    setupAuthForms();
}

function setupAuthForms() {
    const registerForm = document.getElementById("register-form");
    const loginForm = document.getElementById("login-form");
    const toggleLoginLink = document.getElementById("toggle-login");
    const toggleRegisterLink = document.getElementById("toggle-register");

    if (registerForm) {
      registerForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = registerForm.querySelector('#auth-email').value;
        const password = registerForm.querySelector('#auth-password').value;
        const nombre = registerForm.querySelector('#auth-nombre').value.trim();
        const nombreLower = nombre.toLowerCase();

        if (!nombre) {
          mostrarMensaje("Por favor, introduce tu nombre de jugador.", "error", "global-mensaje");
          return;
        }
        
        const qNombreExistente = query(usuariosCol, where("nombre", "==", nombreLower));
        try {
          const snapshotNombreExistente = await getDocs(qNombreExistente); 
          
          if (!snapshotNombreExistente.empty) {
              mostrarMensaje("Este nombre de jugador ya está en uso. Por favor, elige otro.", "error", "global-mensaje");
              return; 
          }
        } catch (error) {
          console.error("AUTH: Error al verificar unicidad de nombre (pre-Auth).", error);
          mostrarMensaje("Error al verificar nombre de jugador. Intenta de nuevo.", "error", "global-mensaje");
          return;
        }

        try {
          const userCredential = await createUserWithEmailAndPassword(auth, email, password);
          const user = userCredential.user;

          await updateProfile(user, { displayName: nombre });

          await setDoc(doc(db, "usuarios", user.uid), {
            email: user.email,
            nombre: nombreLower,
            nombreOriginal: nombre,
            uid: user.uid,
            esCapitan: false,
            equipoCapitaneadoId: null
          });

          mostrarMensaje("Cuenta creada correctamente. ¡Bienvenido, " + nombre + "!", "exito", "global-mensaje");

        } catch (error) {
          console.error("AUTH: Error al crear usuario o documento de Firestore (post-Auth):", error);
          mostrarMensaje("Error al crear cuenta: " + error.message, "error", "global-mensaje");
        }
      });
    }

    if (loginForm) {
      loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = loginForm.querySelector('#auth-email').value;
        const password = loginForm.querySelector('#auth-password').value;
        try {
          await signInWithEmailAndPassword(auth, email, password);
          mostrarMensaje("Sesión iniciada correctamente. ¡Bienvenido!", "exito", "global-mensaje");
        } catch (error) {
          console.error("AUTH: Error directo de signInWithEmailAndPassword:", error);
          mostrarMensaje("Error al iniciar sesión: " + error.message, "error", "global-mensaje");
        }
      });
    }

    if (toggleLoginLink) {
      toggleLoginLink.addEventListener("click", (e) => {
        e.preventDefault();
        renderAuthForm(true);
      });
    }

    if (toggleRegisterLink) {
      toggleRegisterLink.addEventListener("click", (e) => {
        e.preventDefault();
        renderAuthForm(false);
      });
    }
}

async function displayUserProfile(user) {
  let userName = user.displayName;
  let userDocData;

  const userDocRef = doc(db, "usuarios", user.uid);
  try {
    const userDocSnap = await getDoc(userDocRef);
    
    if (!userDocSnap.exists()) {
        await setDoc(userDocRef, {
            email: user.email,
            nombre: (user.displayName || user.email.split('@')[0]).toLowerCase(),
            nombreOriginal: user.displayName || user.email.split('@')[0],
            uid: user.uid,
            esCapitan: false,
            equipoCapitaneadoId: null
        });
        userDocData = (await getDoc(userDocRef)).data(); 
    } else {
        userDocData = userDocSnap.data();
    }
  } catch (error) {
    console.error("PROFILE: ERROR al leer/crear documento de usuario en Firestore:", error);
    mostrarMensaje("Error al cargar perfil de usuario. Contacta a soporte.", "error", "global-mensaje");
    return;
  }
  
  if (!userName) {
    userName = user.email;
  }

  let profileHtml = `
    <h2>Mi perfil</h2>
    <p><strong>Email:</strong> ${user.email}</p>
    <p><strong>Nombre de Jugador:</strong> <span id="display-user-name">${userName}</span></p>
    <input type="text" id="edit-user-name" placeholder="Actualizar nombre" value="${userName}" style="display:none; margin-bottom: 10px;">
    <button id="btn-edit-name" style="margin-right: 10px;">Editar Nombre</button>
    <button id="btn-save-name" style="display:none; margin-right: 10px;">Guardar Nombre</button>
    <button id="cerrarSesion">Cerrar sesión</button>
    
    <div id="equipo-section-container" style="margin-top: 30px; border-top: 1px solid #eee; padding-top: 20px;">
      <h3>Mi Equipo</h3>
      <div id="equipo-details"></div>
    </div>
  `;
  cuentaSection.innerHTML = profileHtml;

  const btnEditName = document.getElementById('btn-edit-name');
  const btnSaveName = document.getElementById('btn-save-name');
  const editUserNameInput = document.getElementById('edit-user-name');
  const displayUserNameSpan = document.getElementById('display-user-name');
  const equipoDetailsDiv = document.getElementById('equipo-details');

  btnEditName.addEventListener('click', () => {
    displayUserNameSpan.style.display = 'none';
    btnEditName.style.display = 'none';
    editUserNameInput.style.display = 'inline-block';
    btnSaveName.style.display = 'inline-block';
    editUserNameInput.focus();
    editUserNameInput.select();
  });

  btnSaveName.addEventListener('click', async () => {
    const newName = editUserNameInput.value.trim();
    const newNameLower = newName.toLowerCase();
    if (newName && user) {
      const qNombreExistente = query(usuariosCol, where("nombre", "==", newNameLower));
      try {
        const snapshotNombreExistente = await getDocs(qNombreExistente);
        if (!snapshotNombreExistente.empty) {
            const foundDoc = snapshotNombreExistente.docs[0];
            if (foundDoc.id !== user.uid) {
                mostrarMensaje("Este nombre de jugador ya está en uso por otra persona. Por favor, elige otro.", "error", "global-mensaje");
                return;
            }
        }
      } catch (error) {
        console.error("PROFILE: Error al verificar unicidad de nombre al guardar:", error);
        mostrarMensaje("Error al verificar nombre. Intenta de nuevo.", "error", "global-mensaje");
        return;
      }

      try {
        await updateProfile(user, { displayName: newName });
        await setDoc(doc(db, "usuarios", user.uid), { 
            nombre: newNameLower,
            nombreOriginal: newName
        }, { merge: true });
        
        if (userDocData && userDocData.esCapitan && userDocData.equipoCapitaneadoId) {
            const equipoRef = doc(db, "equipos", userDocData.equipoCapitaneadoId);
            const equipoSnap = await getDoc(equipoRef);
            if(equipoSnap.exists()){
                const equipoData = equipoSnap.data();
                const updatedJugadoresNombres = equipoData.jugadoresNombres.map(name => 
                    (name === userName ? newName : name) 
                );
                await updateDoc(equipoRef, {
                    capitanNombre: newName,
                    jugadoresNombres: updatedJugadoresNombres
                });
            }
        }
        mostrarMensaje("Nombre actualizado correctamente.", "exito", "global-mensaje");
        displayUserProfile(user); 
        if (window.location.hash.substring(1) === 'partidos') {
            cargarPartidos();
            cargarMisPartidos();
        }
      } catch (error) {
        console.error("PROFILE: Error al actualizar perfil o nombre en Firestore:", error);
        mostrarMensaje("Error al actualizar nombre: " + error.message, "error", "global-mensaje");
      }
    } else {
      mostrarMensaje("Por favor, introduce un nombre válido.", "error", "global-mensaje");
    }
  });


  document.getElementById("cerrarSesion").addEventListener("click", () => {
    signOut(auth).then(() => {
      mostrarMensaje("Sesión cerrada.", "exito", "global-mensaje");
    }).catch(e => {
        console.error("AUTH: Error al cerrar sesión:", e);
        mostrarMensaje("Error al cerrar sesión: " + e.message, "error", "global-mensaje")
    });
  });

  let equipoHtmlContent = '';
  let isCaptainOfATeam = false;

  const qAllUserTeams = query(equiposCol, where("jugadoresUids", "array-contains", user.uid));
  try {
    const allUserTeamsSnap = await getDocs(qAllUserTeams);
    
    let teamsWherePlayer = [];
    allUserTeamsSnap.forEach(doc => {
        teamsWherePlayer.push({ id: doc.id, data: doc.data() });
    });

    if (userDocData && userDocData.esCapitan && userDocData.equipoCapitaneadoId) {
      const currentTeamId = userDocData.equipoCapitaneadoId; 
      const equipoRef = doc(db, "equipos", currentTeamId);
      const equipoSnap = await getDoc(equipoRef);

      if (equipoSnap.exists()) {
        const equipoData = equipoSnap.data();
        isCaptainOfATeam = true;

        equipoHtmlContent += `
          <h4>Capitán de Equipo:</h4>
          <p>Eres Capitán del equipo <strong>${equipoData.nombre}</strong>.</p>
          <p><strong>Jugadores:</strong></p>
          <ul id="team-players-list">
            ${equipoData.jugadoresNombres.map(jugador => `<li>${jugador}</li>`).join('')}
          </ul>
          <input type="text" id="search-player-name" placeholder="Buscar jugador por nombre">
          <button id="btn-search-player">Buscar</button>
          <div id="player-search-results" style="margin-top: 10px;"></div>
          <button id="btn-delete-team" style="background-color: #dc3545;">Eliminar Equipo</button>
          <hr style="margin-top: 20px; margin-bottom: 20px; border-top: 1px dashed #ccc;">
        `;
      } else {
        await updateDoc(doc(db, "usuarios", user.uid), { esCapitan: false, equipoCapitaneadoId: null });
        equipoHtmlContent += `<p>Error: Tu equipo de capitán no se encontró. Hemos corregido tu estado de capitán.</p>`;
        isCaptainOfATeam = false;
      }
    }

    const otherTeamsWherePlayer = teamsWherePlayer.filter(team => 
        !(isCaptainOfATeam && team.id === userDocData.equipoCapitaneadoId)
    );

    if (otherTeamsWherePlayer.length > 0) {
        equipoHtmlContent += `<h4>Jugador en otros Equipos:</h4><ul>`;
        otherTeamsWherePlayer.forEach(team => {
            equipoHtmlContent += `<li>${team.data.nombre}</li>`;
        });
        equipoHtmlContent += `</ul><hr style="margin-top: 20px; margin-bottom: 20px; border-top: 1px dashed #ccc;">`;
    }

    equipoHtmlContent += `
        <h4>Crear Nuevo Equipo:</h4>
        <p>¡Crea tu propio equipo y conviértete en capitán!</p>
        <input type="text" id="new-team-name" placeholder="Nombre de tu nuevo equipo">
        <button id="btn-create-team">Crear Equipo</button>
    `;

    equipoDetailsDiv.innerHTML = equipoHtmlContent;

    if (isCaptainOfATeam && userDocData && userDocData.equipoCapitaneadoId) {
        const currentTeamId = userDocData.equipoCapitaneadoId; 
        const btnSearchPlayer = document.getElementById('btn-search-player');
        const searchPlayerNameInput = document.getElementById('search-player-name');
        const btnDeleteTeam = document.getElementById('btn-delete-team');

        if (btnSearchPlayer) { 
            btnSearchPlayer.addEventListener('click', () => searchAndAddPlayer(currentTeamId));
        }
        if (searchPlayerNameInput) {
            searchPlayerNameInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    searchAndAddPlayer(currentTeamId);
                }
            });
        }
        if (btnDeleteTeam) {
            btnDeleteTeam.addEventListener('click', () => deleteTeam(currentTeamId, user.uid));
        }
    }

    const btnCreateTeam = document.getElementById('btn-create-team');
    if (btnCreateTeam) {
        btnCreateTeam.addEventListener('click', createTeam);
    }

  } catch (error) {
    console.error("PROFILE: ERROR general al cargar información del equipo:", error);
    mostrarMensaje("Error al cargar la información de tus equipos. Intenta de nuevo.", "error", "global-mensaje");
  }
}

onAuthStateChanged(auth, async user => {
  if (user) {
    const userDocRef = doc(db, "usuarios", user.uid);
    
    try {
        const userDocSnap = await getDoc(userDocRef);
        
        if (!userDocSnap.exists()) {
            await setDoc(userDocRef, {
                email: user.email,
                nombre: (user.displayName || user.email.split('@')[0]).toLowerCase(),
                nombreOriginal: user.displayName || user.email.split('@')[0],
                uid: user.uid,
                esCapitan: false,
                equipoCapitaneadoId: null
            });
        }
        
        displayUserProfile(user); 
        setupInvitationsListener(user.uid); 
        const currentHash = window.location.hash.substring(1);
        const protectedRoutes = ['crear', 'partidos', 'notificaciones', 'torneo'];
        if (currentHash === '' || currentHash === 'cuenta' || protectedRoutes.includes(currentHash)) {
            navigateTo('partidos');
        } else {
            navigateTo(currentHash);
        }
    } catch (firestoreError) {
        console.error("AUTH: ERROR al leer/crear documento de usuario en Firestore:", firestoreError);
        mostrarMensaje("Error al cargar perfil de usuario. Contacta a soporte.", "error", "global-mensaje");
    }
  } else {
    renderAuthForm(false);
    if (notificationCountSpan) {
        notificationCountSpan.textContent = '0';
        notificationCountSpan.style.display = 'none';
    }
    if (unsubscribeInvitationsListener) {
        unsubscribeInvitationsListener(); 
        unsubscribeInvitationsListener = null;
    }

    const currentHash = window.location.hash.substring(1);
    const protectedRoutes = ['crear', 'partidos', 'notificaciones', 'torneo'];
    if (protectedRoutes.includes(currentHash)) {
        navigateTo('cuenta');
    } else {
    }
  }
});

document.addEventListener('DOMContentLoaded', () => {
    const btnCrear = document.getElementById("btnCrear");
    if (btnCrear) {
        btnCrear.addEventListener("click", crearPartido);
    }
});