import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCart } from './CartContext';
import './Checkout.css';

const Checkout = () => {
  const { items, total } = useCart();
  const [searchParams] = useSearchParams();
  const [address, setAddress] = useState({
    street: '', city: '', zipCode: '', country: ''
  });
  const [success, setSuccess] = useState(false);
  const [paymentMode, setPaymentMode] = useState<'standard' | 'polar'>('standard');
  const [error, setError] = useState('');

  const paymentStatus = searchParams.get('payment');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAddress(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async () => {
    setError('');
    if (!address.street || !address.city || !address.zipCode || !address.country) {
      setError("Veuillez renseigner tous les champs de l'adresse.");
      return;
    }

    try {
      if (paymentMode === 'polar') {
        const polarRes = await fetch('http://localhost:3001/api/checkout/polar-sandbox', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: total,
            productName: `Panier e-commerce (${items.length} articles)`,
            customerEmail: 'client@deve427.local',
          }),
        });

        if (!polarRes.ok) {
          throw new Error("Erreur lors de l'initialisation du paiement sandbox Polar.sh.");
        }

        const polarData = await polarRes.json();
        window.location.href = polarData.checkoutUrl || '/checkout?payment=success';
        return;
      }

      const response = await fetch('http://localhost:3001/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: 1,
          address,
          items: items.map(i => ({
            productId: i.productId,
            quantity: i.quantity,
            unitPrice: i.price,
          })),
        }),
      });
      if (response.ok) {
        setSuccess(true);
      } else {
        throw new Error("Erreur lors de la validation de la commande.");
      }
    } catch (err: any) {
      setError(err.message || "Une erreur est survenue.");
    }
  };

  if (success) return (
    <div className="checkout-success">
      <h2>✅ Commande confirmée !</h2>
      <p>Merci pour votre achat. Vous serez livré prochainement.</p>
    </div>
  );

  if (items.length === 0) return null;

  return (
    <div className="checkout-container">
      <div className="checkout-card">
        <h1 className="checkout-title">Paiement</h1>
        {paymentStatus === 'success' && (
          <div style={{ background: '#e6fffa', color: '#234e52', padding: '10px', marginBottom: '15px', borderRadius: '4px' }}>
            Paiement Polar.sh sandbox réussi ! Votre commande a été enregistrée.
          </div>
        )}
        {paymentStatus === 'cancel' && (
          <div style={{ background: '#fffaf0', color: '#744210', padding: '10px', marginBottom: '15px', borderRadius: '4px' }}>
            Paiement Polar.sh annulé. Vous pouvez réessayer.
          </div>
        )}
        {error && <div className="error-message" style={{ color: 'red', marginBottom: '10px' }}>{error}</div>}
        <p className="checkout-subtitle">Indiquez votre adresse de livraison</p>
        <div className="checkout-field">
          <label>Rue</label>
          <input name="street" placeholder="12 rue de la Paix" onChange={handleChange} />
        </div>
        <div className="checkout-field">
          <label>Ville</label>
          <input name="city" placeholder="Paris" onChange={handleChange} />
        </div>
        <div className="checkout-field">
          <label>Code postal</label>
          <input name="zipCode" placeholder="75001" onChange={handleChange} />
        </div>
        <div className="checkout-field">
          <label>Pays</label>
          <input name="country" placeholder="France" onChange={handleChange} />
        </div>
        <div className="payment-mode-selector" style={{ margin: '15px 0' }}>
          <label style={{ marginRight: '15px', cursor: 'pointer' }}>
            <input
              type="radio"
              name="paymentMode"
              value="standard"
              checked={paymentMode === 'standard'}
              onChange={() => setPaymentMode('standard')}
            />{' '}
            Paiement standard
          </label>
          <label style={{ cursor: 'pointer' }}>
            <input
              type="radio"
              name="paymentMode"
              value="polar"
              checked={paymentMode === 'polar'}
              onChange={() => setPaymentMode('polar')}
            />{' '}
            Paiement Sandbox Polar.sh
          </label>
        </div>
        <div className="checkout-total">
          <span>Total à payer</span>
          <span>{total.toFixed(2)} €</span>
        </div>
        <button className="btn-pay" onClick={handleSubmit}>
          {paymentMode === 'polar' ? 'Payer avec Polar.sh Sandbox' : 'Confirmer la commande'}
        </button>
      </div>
    </div>
  );
};

export default Checkout;