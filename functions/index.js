const functions = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

exports.enviarInvitacionEquipo = functions.https.onCall(async (data, context) => {
    functions.logger.info("Context Auth:", context.auth);

    if (!context.auth) {
        functions.logger.warn("Usuario no autenticado. Context.auth es undefined.");
        throw new functions.https.HttpsError("unauthenticated", "Debes estar autenticado para usar esta función.");
    }

    const authenticatedUid = context.auth.uid;
    functions.logger.info("Autenticación automática exitosa. UID:", authenticatedUid);

    if (!authenticatedUid) {
        throw new functions.https.HttpsError("unauthenticated", "Solo usuarios autenticados pueden enviar invitaciones.");
    }

    const { equipoId, emailInvitado } = data;
    if (!equipoId || !emailInvitado) {
        throw new functions.https.HttpsError("invalid-argument", "Faltan datos necesarios (equipoId o emailInvitado).");
    }

    const capitanUid = authenticatedUid;

    try {
        const equipoDoc = await db.collection("equipos").doc(equipoId).get();
        if (!equipoDoc.exists) {
            throw new functions.https.HttpsError("not-found", "El equipo no existe.");
        }
        const equipoData = equipoDoc.data();

        if (equipoData.capitanUid !== capitanUid) {
            throw new functions.https.HttpsError("permission-denied", "Solo el capitán puede enviar invitaciones.");
        }

        const userQuery = await db.collection("usuarios").where("email", "==", emailInvitado).limit(1).get();

        if (userQuery.empty) {
            throw new functions.https.HttpsError("not-found", "El usuario invitado no existe.");
        }

        const invitadoDoc = userQuery.docs[0];
        const invitadoData = invitadoDoc.data();
        const invitadoUid = invitadoDoc.id;
        const invitadoNombre = invitadoData.nombreOriginal || invitadoData.nombre || emailInvitado;

        const existingInvQuery = await db.collection("invitaciones")
            .where("equipoId", "==", equipoId)
            .where("invitadoUid", "==", invitadoUid)
            .where("estado", "==", "pendiente")
            .limit(1)
            .get();

        if (!existingInvQuery.empty) {
            throw new functions.https.HttpsError("already-exists", "Ya existe una invitación pendiente para este jugador.");
        }

        await db.collection("invitaciones").add({
            equipoId: equipoId,
            equipoNombre: equipoData.nombre || "Sin nombre",
            capitanUid: capitanUid,
            capitanNombre: equipoData.capitanNombre || "Capitán",
            invitadoUid: invitadoUid,
            invitadoEmail: emailInvitado,
            invitadoNombre: invitadoNombre,
            estado: "pendiente",
            timestamp: admin.firestore.FieldValue.serverTimestamp()
        });

        return { status: "success", message: "Invitación enviada exitosamente." };

    } catch (error) {
        console.error("FUNC: Error al enviar invitación:", error);
        throw new functions.https.HttpsError("internal", "Error al enviar invitación.");
    }
});
