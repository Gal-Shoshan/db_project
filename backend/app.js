require('dotenv').config();
/*
if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) {
    throw new Error('AUTH_SECRET must be set to a random value of at least 32 characters.');
}
*/
const express = require('express');

const app = express();

const authRoutes = require('./routes/authRoutes');
const { requireAuth } = require('./middleware/auth');
const importRoutes = require('./routes/importRoutes');
const productionRoutes = require('./routes/productionRoutes');
const tradeRoutes = require('./routes/tradeRoutes');

const errorHandler = require('./middleware/errorHandler');

app.use(express.json());

app.get('/', (req, res) => {
    res.send('DBWorkshop API is running');
});

app.use('/api/auth', authRoutes);
app.use('/api/imports', requireAuth, importRoutes);
app.use('/api/production', requireAuth, productionRoutes);
app.use('/api/trades', requireAuth, tradeRoutes);

app.use(errorHandler);

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});