const bcrypt = require("bcryptjs");

const passwordBaru = "admin123";
const hash = bcrypt.hashSync(passwordBaru, 10);

console.log(hash);