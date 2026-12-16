const mongoose = require('mongoose');
const logger   = require('../observability/logger');

const connectDB = async () => {
  const mongoUri = `mongodb://${process.env.MONGO_HOST}:${process.env.MONGO_PORT}/${process.env.MONGO_DB}`;
  try {
    await mongoose.connect(mongoUri);
    logger.info('Connected to MongoDB', { mongo_uri: mongoUri });
  } catch (err) {
    logger.error('MongoDB connection error', { error: err.message });
    process.exit(1);
  }
};

module.exports = connectDB;
