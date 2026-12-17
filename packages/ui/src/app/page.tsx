// Fix: replace copied Home.tsx with minimal working page (#1303)
export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8">
      <HeroSection />
      <div className="mt-8 text-center">
        <p className="text-gray-600 text-sm">
          <Link href="/app" className="font-medium underline">
            Go to the app â
          </Link>
        </p>
      </div>
    </main>
  );
}
