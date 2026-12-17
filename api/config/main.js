
const nodemailer = require('nodemailer')

const transporter = nodemailer.createTransport({
    host: 'smtp-relay.brevo.com',
    port: 587,
    secure: false,
    auth: { user: process.env.CORREO_EMPRESA, pass: process.env.CORREO_PASSWORD }
})

async function enviarCorreos(datos) {
    const { nombre, correo_electronico, telefono, asunto, mensaje } = datos

    const correoAdmin = {
        from: { name: 'Wild Motors', address: process.env.CORREO_REMITENTE },
        to: process.env.CORREO_REMITENTE,
        replyTo: correo_electronico,
        subject: `Nueva consulta: ${asunto}`,
        text: `
Nueva consulta recibida en Wild Motors.

Nombre: ${nombre}
Correo: ${correo_electronico}
Teléfono: ${telefono || 'No proporcionado'}
Asunto: ${asunto}

Mensaje:
${mensaje}
        `
    }

    const correoCliente = {
        from: { name: 'Wild Motors', address: process.env.CORREO_REMITENTE },
        to: correo_electronico,
        subject: 'Recibimos tu consulta - Wild Motors',
        text: `
Hola ${nombre}.

Recibimos correctamente tu consulta.
Asunto: ${asunto}

Nuestro equipo de Wild Motors se pondrá en contacto contigo lo antes posible.

Gracias por confiar en nosotros.
Wild Motors.
        `
    }

    await transporter.sendMail(correoAdmin)
    await transporter.sendMail(correoCliente)
}

module.exports = enviarCorreos
