require('dotenv').config();

const express = require('express');

const app = express();

const importRoutes = require('./routes/importRoutes');
const productionRoutes = require('./routes/productionRoutes');
const tradeRoutes = require('./routes/tradeRoutes');

const errorHandler = require('./middleware/errorHandler');

app.use(express.json());

app.get('/', (req, res) => {
    res.send('DBWorkshop API is running');
});

app.use('/api/imports', importRoutes);
app.use('/api/production', productionRoutes);
app.use('/api/trades', tradeRoutes);

app.use(errorHandler);

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});