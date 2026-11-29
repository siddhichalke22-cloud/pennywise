const express = require('express');
const { body } = require('express-validator');
const {
  createGroup,
  getUserGroups,
  getGroupById,
  getGroupBalances,
  getGroupSettlementPlan,
  addMember,
  validateJoinCode,
  joinGroupByCode,
} = require('../controllers/groupController');
const { createExpense, getGroupExpenses } = require('../controllers/expenseController');
const {
  recordSettlement,
  getSettlementHistory,
} = require('../controllers/settlementController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');

const router = express.Router();

// Public endpoint to validate join code before unauthenticated user registers/logs in
router.get('/validate-code/:joinCode', validateJoinCode);

// All remaining group routes require JWT authentication
router.use(protect);

router.post(
  '/join',
  [
    body('joinCode')
      .trim()
      .notEmpty()
      .withMessage('Join code is required')
      .isAlphanumeric()
      .withMessage('Join code must contain only letters and numbers')
      .isLength({ min: 6, max: 10 })
      .withMessage('Join code must be between 6 and 10 characters'),
  ],
  validate,
  joinGroupByCode
);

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

// GET /api/groups/:groupId/balances - Server-calculated member net balances
router.get('/:groupId/balances', getGroupBalances);

// GET /api/groups/:groupId/settlements - Simplified settlement plan from server balances
router.get('/:groupId/settlements', getGroupSettlementPlan);

// POST /api/groups/:groupId/settlements - Record a settlement payment
router.post(
  '/:groupId/settlements',
  [
    body('amount')
      .isFloat({ gt: 0 })
      .withMessage('Settlement amount must be greater than 0'),
  ],
  validate,
  recordSettlement
);

// GET /api/groups/:groupId/settlements/history - Recorded settlement history
router.get('/:groupId/settlements/history', getSettlementHistory);

// GET /api/groups/:groupId/expenses - Paginated & filterable group expense history
router.get('/:groupId/expenses', getGroupExpenses);

// POST /api/groups/:groupId/expenses - Add shared expense inside a group
router.post(
  '/:groupId/expenses',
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
  createExpense
);

module.exports = router;
