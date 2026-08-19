import './globals.css';

export const metadata = {
  title: 'Gestion Abonnements',
  description: 'Gestion des abonnements chatbots',
  icons: {
    icon: '/logo.png',
    shortcut: '/logo.png',
    apple: '/logo.png',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
