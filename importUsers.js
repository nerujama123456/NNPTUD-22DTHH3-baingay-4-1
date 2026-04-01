const ExcelJS = require('exceljs');
const mongoose = require('mongoose');
const crypto = require('crypto');
const roleModel = require('./schemas/roles');
const userModel = require('./schemas/users');
const { sendPasswordEmail } = require('./utils/mailHandler');

mongoose.connect('mongodb://localhost:27017/NNPTUD-S4');
mongoose.connection.once('connected', () => console.log('MongoDB connected'));

function genPassword() {
    return crypto.randomBytes(12).toString('base64').slice(0, 16);
}

async function run() {
    // Tìm role 'user'
    let role = await roleModel.findOne({ name: 'user' });
    if (!role) {
        role = await roleModel.create({ name: 'user', description: 'Người dùng thông thường' });
        console.log('Đã tạo role user:', role._id);
    }

    // Đọc file Excel
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile('./uploads/user.xlsx');
    const ws = wb.worksheets[0];

    const rows = [];
    ws.eachRow((row, i) => {
        if (i === 1) return; // bỏ header
        const username = row.getCell(1).value?.toString().trim();
        const rawEmail = row.getCell(2).value;
        const email = (typeof rawEmail === 'object' ? rawEmail?.result : rawEmail)?.toString().trim();
        if (username && email) rows.push({ username, email });
    });

    console.log(`Tìm thấy ${rows.length} user trong file`);

    for (const { username, email } of rows) {
        try {
            // bỏ qua nếu user đã tồn tại
            const exists = await userModel.findOne({ $or: [{ username }, { email }] });
            if (exists) { console.log(`- skip ${username} (đã tồn tại)`); continue; }

            const password = genPassword();
            const newUser = new userModel({ username, email, password, role: role._id });
            await newUser.save();
            await sendPasswordEmail(email, username, password);
            console.log(`✓ ${username} (${email}) - password: ${password}`);
            await new Promise(r => setTimeout(r, 1500)); // delay 1.5s tránh rate limit
        } catch (err) {
            console.error(`✗ ${username}: ${err.message}`);
        }
    }

    await mongoose.disconnect();
    console.log('Done!');
}

run();
