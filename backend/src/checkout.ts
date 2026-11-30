import { Router } from 'express';
import { createOrder } from './ordersRepository';

const router = Router();

router.post('/orders', async (req, res) => {
  try {
    const { userId, address, items } = req.body;
    const orderId = await createOrder(userId, address, items);
    res.status(201).json({ orderId });
  } catch {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

router.post('/checkout/polar-sandbox', async (req, res) => {
  try {
    const { amount, productName, customerEmail } = req.body;
    const polarApiKey = process.env.POLAR_API_KEY || 'sandbox_mock_key';
    const isSandbox = process.env.POLAR_SANDBOX !== 'false';

    // Simulation of Polar.sh sandbox checkout session creation
    if (!amount || amount <= 0) {
      res.status(400).json({ message: 'Montant invalide' });
      return;
    }

    const checkoutUrl = `https://sandbox.polar.sh/checkout/mock_session_${Date.now()}`;
    res.status(200).json({
      checkoutUrl,
      sandbox: isSandbox,
      apiKeyConfigured: Boolean(process.env.POLAR_API_KEY),
      productName: productName || 'Commande DEVE427',
      amount
    });
  } catch {
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

export default router;