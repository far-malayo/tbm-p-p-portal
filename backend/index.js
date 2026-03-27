require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const authRoutes     = require('./routes/auth');
const submitRequestRoutes  = require('./routes/submitRequest');
const requestRoutes  = require('./routes/requests');
const managerRoutes  = require('./routes/managers');
const adminRoutes = require('./routes/admins');
const authMiddleware = require('./middleware/auth');

const app = express();

app.use(express.json());
app.use(cookieParser());

app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:3000',
  credentials: true
}));

// Public routes
app.use('/api/auth',     authRoutes);
app.use('/api/submitRequests', submitRequestRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/managers', managerRoutes);
app.use('/api/admins', adminRoutes);



const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));