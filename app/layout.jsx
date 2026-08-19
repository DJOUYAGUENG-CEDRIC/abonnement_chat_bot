import './globals.css';

export const metadata = {
  title: 'Gestion Abonnements',
  description: 'Gestion des abonnements chatbots',
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
