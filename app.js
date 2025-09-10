require('dotenv').config();
const express = require('express');
const fs = require('fs');
const path = require('path');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const QRCode = require('qrcode');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static('public'));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.set('view engine', 'ejs');

const usersPath = './data/users.json';
let users = JSON.parse(fs.readFileSync(usersPath));

// Middleware di autenticazione semplice
app.use((req, res, next) => {
  const userId = req.query.user || null;
  req.user = users.find(u => u.id === userId);
  next();
});

app.get('/', (req, res) => {
  if (!req.user) return res.status(403).send("Accesso non autorizzato");
  res.render('index', { config: req.user });
});

app.post('/create-checkout-session', async (req, res) => {
  if (!req.user) return res.status(403).send("Accesso non autorizzato");

  const { description, amount } = req.body;
  try {
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card', 'klarna'],
      line_items: [{
        price_data: {
          currency: req.user.currency,
          product_data: { name: description },
          unit_amount: Math.round(amount * 100),
        },
        quantity: 1,
      }],
      mode: 'payment',
      success_url: req.user.successUrl,
      cancel_url: req.user.cancelUrl,
    });
    res.json({ url: session.url });
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.get('/qr', async (req, res) => {
  const url = req.query.url;
  if (!url) return res.status(400).send('Missing url query parameter');
  try {
    const qrDataUrl = await QRCode.toDataURL(url);
    const img = Buffer.from(qrDataUrl.split(',')[1], 'base64');
    res.writeHead(200, {
      'Content-Type': 'image/png',
      'Content-Length': img.length
    });
    res.end(img);
  } catch (err) {
    res.status(500).send('Error generating QR code');
  }
});

app.get('/success', (req, res) => {
  res.render('success');
});

app.listen(PORT, () => {
  console.log(`POS multi-negozio avviato su http://localhost:${PORT}`);
});
