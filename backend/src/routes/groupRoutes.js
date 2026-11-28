const express = require('express');
const { body } = require('express-validator');
const {
  createGroup,
  getUserGroups,
  getGroupById,
  addMember,
} = require('../controllers/groupController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');

const router = express.Router();

// All group routes require JWT authentication
router.use(protect);

router.route('/')
  .get(getUserGroups)
  .post(
    [
      body('name')
        .trim()
        .notEmpty()
        .withMessage('Group name is required')
        .isLength({ min: 2, max: 60 })
        .withMessage('Group name must be between 2 and 60 characters'),
      body('description')
        .optional()
        .trim()
        .isLength({ max: 250 })
        .withMessage('Description cannot exceed 250 characters'),
    ],
    validate,
    createGroup
  );

router.route('/:id')
  .get(getGroupById);

router.route('/:id/members')
  .post(
    [body('userId').notEmpty().withMessage('User ID is required')],
    validate,
    addMember
  );

module.exports = router;
