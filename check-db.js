
const Database = require("better-sqlite3");

const db = new Database("school-portal.db", { readonly: true });

console.log("\n--- ROUTINE TABLE ---");
console.log(db.prepare("SELECT * FROM class_routine").all());

console.log("\n--- USER ACCOUNTS ---");
console.log(
  db.prepare(
    "SELECT id, full_name, email, student_class, section, roll_number, role FROM users"
  ).all()
);

db.close();
