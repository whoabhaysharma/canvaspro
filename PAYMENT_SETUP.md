# Admin Credit Management System Setup Guide

This document explains how to set up the admin-based credit management system for the Vakeel AI application.

## Features

✅ **Admin-Based Credit Management**
✅ **Firebase Firestore Database for Credit Tracking**
✅ **Credit-based System for AI Generation**
✅ **User Transaction History**
✅ **Admin Panel for Credit Management**
✅ **Email-based User Identification**

## System Overview

This simplified credit system allows designated administrators to manually add credits to any user account using their email address. There are no payment gateways involved - credits are managed entirely by administrators.

## Setup Instructions

### 1. Admin Configuration

**Environment Variables:**

**Frontend (.env.local):**
```bash
NEXT_PUBLIC_ADMIN_EMAIL=admin@vakeel.ai
```

**Backend (functions/.env):**
```bash
ADMIN_EMAIL=admin@vakeel.ai
```

Replace `admin@vakeel.ai` with the actual email address of the administrator.

### 2. Firebase Setup

**Firestore Database Rules:**
```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users can read/write their own data
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    
    // Users can read their own transactions
    match /transactions/{transactionId} {
      allow read: if request.auth != null && resource.data.userId == request.auth.uid;
    }
  }
}
```

### 3. Deploy Functions

```bash
cd functions
npm install
firebase deploy --only functions
```

## How It Works

### For Regular Users:
1. User selects area in PDF and enters AI prompt
2. System checks if user has sufficient credits
3. If no credits, user is informed to contact administrator
4. AI generation proceeds only if user has credits

### For Administrators:
1. Admin logs in with the designated admin email
2. Admin can access the Admin Panel from the credits display
3. Admin can add credits to any user by entering their email
4. Admin can view all users and their current credit balances
5. All credit additions are tracked with transaction history

## Admin Panel Features

### Add Credits Tab:
- Enter user email address
- Specify number of credits to add
- Optional reason for the credit addition
- Immediate credit addition with confirmation

### Manage Users Tab:
- View all registered users
- See current credit balances
- Search users by email
- Quick access to add credits for any user

## User Flow

### First-time Users:
1. User signs up/logs in to the application
2. User has 0 credits initially
3. User attempts to use AI generation
4. System prompts user to contact administrator
5. Administrator manually adds credits to user's account
6. User can then use AI generation features

### Credit Usage:
- Each AI generation costs 1 credit
- Credits are deducted immediately upon successful generation
- Transaction history is maintained for all credit usage
- Users can see their current balance in the credits display

## API Endpoints

### Firebase Cloud Functions:

1. **addCreditsToUser**: Adds credits to user by email (admin only)
2. **getAllUsers**: Gets list of all users with credit balances (admin only)

## Security Features

- **Admin-only Access**: Only designated admin email can add credits
- **Email Verification**: Admin functions verify the caller's email
- **User Isolation**: Users can only see their own credit balance and history
- **Transaction Logging**: All credit additions are logged with admin details

## File Structure

```
src/
├── components/
│   ├── AdminPanel.js        # Admin interface for credit management
│   ├── CreditsDisplay.js    # Credits balance display
│   └── PdfViewer.js         # Updated with admin integration
├── hooks/
│   └── usePayment.js        # Payment operations hook
└── lib/
    └── payment.js           # Payment utility functions (simplified)

functions/
└── index.js                 # Firebase Cloud Functions
```

## Testing

1. **Set up admin email** in environment variables
2. **Deploy functions** to Firebase
3. **Login with admin email** to access admin panel
4. **Test credit addition** by adding credits to a test user
5. **Verify credit deduction** by using AI generation

## Troubleshooting

### Common Issues:

1. **"Access Denied" in Admin Panel**
   - Verify admin email is correctly set in environment variables
   - Ensure you're logged in with the exact admin email

2. **"Function Not Found"**
   - Deploy Firebase functions: `firebase deploy --only functions`
   - Check function names match the implementation

3. **"User Not Found" when adding credits**
   - The system will create a new user automatically
   - Ensure the email address is correct

## Benefits of This System

- **Simple Setup**: No payment gateway integration required
- **Full Control**: Administrator has complete control over credit distribution
- **Flexible**: Credits can be added for various reasons (promotional, support, etc.)
- **Transparent**: All credit additions are logged and tracked
- **Secure**: Only designated administrators can modify credits

---

**Note**: This system is designed for controlled environments where manual credit management is preferred over automated payments.