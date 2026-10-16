const defaultConfig = require("./default");

module.exports = {
    ...defaultConfig,
    database: {
        uri: process.env.MONGO_URI || "mongodb://localhost:27017/mpesa_connect_dev"
    }
};
