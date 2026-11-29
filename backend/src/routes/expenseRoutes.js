const express = require('express');
const { body } = require('express-validator');
const {
  createExpense,
  getGroupExpenses,
  getExpenseById,
  updateExpense,
  deleteExpense,
} = require('../controllers/expenseController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');

const router = express.Router();

router.use(protect);

router.route('/')
  .post(
    [
      body('title').optional().trim().notEmpty().withMessage('Title cannot be empty'),
      body('amount').isFloat({ gt: 0 }).withMessage('Amount must be greater than 0'),
      body('groupId').notEmpty().withMessage('Group ID is required'),
    ],
    validate,
    createExpense
  );

router.route('/group/:groupId')
  .get(getGroupExpenses);

router.route('/:expenseId')
  .get(getExpenseById)
  .put(
    [
      body('title')
        .trim()
        .notEmpty()
        .withMessage('Expense title is required')
        .isLength({ max: 100 })
        .withMessage('Title cannot exceed 100 characters'),
      body('amount')
        .isFloat({ gt: 0 })
        .withMessage('Total amount must be greater than 0'),
      body('splitType')
        .optional()
        .isIn(['EQUAL', 'UNEQUAL', 'EXACT', 'PERCENTAGE'])
        .withMessage('Invalid split type'),
    ],
    validate,
    updateExpense
  )
  .delete(deleteExpense);

module.exports = router;
