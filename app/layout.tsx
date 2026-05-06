export const metadata = { title: "Kairex Memory Pipeline" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 24, maxWidth: 900 }}>
        {children}
      </body>
    </html>
  );
}
