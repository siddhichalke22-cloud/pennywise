const mongoose = require('mongoose');
const crypto = require('crypto');
const { GROUP_CATEGORIES } = require('../utils/constants');

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const JOIN_CODE_LENGTH = 6;

/**
 * Generate a random 6-character alphanumeric join code
 * @returns {string}
 */
function generateJoinCode() {
  const bytes = crypto.randomBytes(JOIN_CODE_LENGTH);
  let code = '';
  for (let i = 0; i < JOIN_CODE_LENGTH; i++) {
    code += JOIN_CODE_ALPHABET[bytes[i] % JOIN_CODE_ALPHABET.length];
  }
  return code;
}

const groupMemberSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ['admin', 'member'],
      default: 'member',
    },
    netBalance: {
      type: Number,
      default: 0,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const groupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide a group name'],
      trim: true,
      minlength: [2, 'Group name must be at least 2 characters'],
      maxlength: [60, 'Group name cannot exceed 60 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [250, 'Description cannot exceed 250 characters'],
      default: '',
    },
    category: {
      type: String,
      enum: Object.values(GROUP_CATEGORIES),
      default: GROUP_CATEGORIES.OTHER,
    },
    currency: {
      type: String,
      default: 'USD',
      uppercase: true,
    },
    totalExpenses: {
      type: Number,
      default: 0,
    },
    joinCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      minlength: 6,
      maxlength: 10,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    members: [groupMemberSchema],
  },
  {
    timestamps: true, // Automatically manages createdAt and updatedAt
  }
);

/**
 * Automatically generate a unique short join code before validation if not provided
 */
groupSchema.pre('validate', async function (next) {
  if (!this.joinCode) {
    let code;
    let exists = true;
    let attempts = 0;

    while (exists && attempts < 10) {
      code = generateJoinCode();
      // eslint-disable-next-line no-await-in-loop
      exists = await this.constructor.exists({ joinCode: code });
      attempts += 1;
    }

    this.joinCode = code;
  }
  next();
});

groupSchema.statics.generateJoinCode = generateJoinCode;

module.exports = mongoose.model('Group', groupSchema);
