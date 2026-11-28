const path = require("path");

const ENV_FILE = path.join(__dirname, "../.env");

function loadEnv() {
    try {
        process.loadEnvFile(ENV_FILE);
    } catch (error) {
        if (error.code !== "ENOENT") throw error;
    }
}

function mongoUri() {
    return process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/QLTV";
}

module.exports = { loadEnv, mongoUri };
