var express = require("express");
var router = express.Router();
let userModel = require("../schemas/users");
let roleModel = require("../schemas/roles");
let { CreateAnUserValidator, validatedResult, ModifyAnUser } = require('../utils/validateHandler')
let userController = require('../controllers/users')
let { CheckLogin, CheckRole } = require('../utils/authHandler')
let { uploadExcel } = require('../utils/uploadHandler')
let { sendPasswordEmail } = require('../utils/mailHandler')
const ExcelJS = require('exceljs');
const crypto = require('crypto');

router.get("/", CheckLogin, CheckRole("ADMIN"), async function (req, res, next) {
  let users = await userController.GetAllUser()
  res.send(users);
});

router.get("/:id", CheckLogin, CheckRole("ADMIN", "MODERATOR"), async function (req, res, next) {
  try {
    let result = await userModel.find({ _id: req.params.id, isDeleted: false })
    if (result.length > 0) res.send(result);
    else res.status(404).send({ message: "id not found" });
  } catch (error) {
    res.status(404).send({ message: "id not found" });
  }
});

router.post("/import", uploadExcel.single('file'), async function (req, res, next) {
  if (!req.file) return res.status(400).send({ message: 'Vui lòng upload file Excel' });

  let role = await roleModel.findOne({ name: 'user' });
  if (!role) role = await roleModel.create({ name: 'user', description: 'Người dùng thông thường' });

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(req.file.path);
  const ws = wb.worksheets[0];

  const rows = [];
  ws.eachRow((row, i) => {
    if (i === 1) return;
    const username = row.getCell(1).value?.toString().trim();
    const rawEmail = row.getCell(2).value;
    const email = (typeof rawEmail === 'object' ? rawEmail?.result : rawEmail)?.toString().trim();
    if (username && email) rows.push({ username, email });
  });

  // Trả response trước, gửi mail sau (tránh timeout)
  res.send({ message: `Đang xử lý ${rows.length} user, email sẽ được gửi dần...`, total: rows.length });

  const results = { success: [], failed: [] };
  for (const { username, email } of rows) {
    try {
      const exists = await userModel.findOne({ $or: [{ username }, { email }] });
      if (exists) { results.failed.push({ username, reason: 'đã tồn tại' }); continue; }

      const password = crypto.randomBytes(12).toString('base64').slice(0, 16);
      const newUser = new userModel({ username, email, password, role: role._id });
      await newUser.save();
      await sendPasswordEmail(email, username, password);
      results.success.push({ username, email });
      console.log(`✓ ${username} (${email})`);
    } catch (err) {
      results.failed.push({ username, reason: err.message });
      console.error(`✗ ${username} ERROR:`, err.message);
      console.error(`✗ ${username}: ${err.message}`);
    }
  }
  console.log('Import xong:', results.success.length, 'thành công,', results.failed.length, 'thất bại');
});

router.post("/", CreateAnUserValidator, validatedResult, async function (req, res, next) {
  try {
    let newItem = await userController.CreateAnUser(
      req.body.username, req.body.password, req.body.email, req.body.role,
      req.body.fullName, req.body.avatarUrl, req.body.status, req.body.loginCount
    )
    let saved = await userModel.findById(newItem._id)
    res.send(saved);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

router.put("/:id", ModifyAnUser, validatedResult, async function (req, res, next) {
  try {
    let id = req.params.id;
    let updatedItem = await userModel.findByIdAndUpdate(id, req.body, { new: true });
    if (!updatedItem) return res.status(404).send({ message: "id not found" });
    let populated = await userModel.findById(updatedItem._id)
    res.send(populated);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

router.delete("/:id", async function (req, res, next) {
  try {
    let id = req.params.id;
    let updatedItem = await userModel.findByIdAndUpdate(id, { isDeleted: true }, { new: true });
    if (!updatedItem) return res.status(404).send({ message: "id not found" });
    res.send(updatedItem);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

module.exports = router;
