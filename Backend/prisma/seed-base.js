// npm run seed:base
require("dotenv").config();

const prisma = require("../app/prisma");
const { seedBase } = require("../PopulateDB/base");

seedBase()
  .then(() => console.log("Base seed complete"))
  .catch((error) => {
    console.error("Base seed failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
