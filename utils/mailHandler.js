const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    host: 'sandbox.smtp.mailtrap.io',
    port: 2525,
    auth: {
        user: 'e0e531d479118f',
        pass: 'c128f4f53c5f25'
    }
});

async function sendPasswordEmail(email, username, password) {
    await transporter.sendMail({
        from: '"Shop App" <no-reply@shop.com>',
        to: email,
        subject: 'Tài khoản của bạn đã được tạo',
        html: `<p>Xin chào <b>${username}</b>,</p>
               <p>Tài khoản của bạn đã được tạo thành công.</p>
               <p>Mật khẩu: <b>${password}</b></p>
               <p>Vui lòng đổi mật khẩu sau khi đăng nhập.</p>`
    });
    // delay 1.5s tránh rate limit Mailtrap free plan
    await new Promise(r => setTimeout(r, 1500));
}

module.exports = { sendPasswordEmail };
