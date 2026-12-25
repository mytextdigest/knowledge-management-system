import { Inter } from "next/font/google";
import "./globals.css";
import SessionProviderWrapper from "@/components/auth/SessionProviderWrapper";
import { ThemeProvider } from "@/utils/theme-provider";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata = {
  title: "KMS - Document Management System",
  description: "A modern document management system for organizing and processing your text files",
};

export async function generateStaticParams() {
  return [];
}

// export const dynamicParams = true;

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="antialiased">
        <ThemeProvider>
          <SessionProviderWrapper>
              {children}
          </SessionProviderWrapper>
        </ThemeProvider>
          

        
      </body>
    </html>
  );
}
