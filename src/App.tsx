import React from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { ExploreView } from './components/ExploreView';
import { FavoritesView, ProfileView } from './components/FavoritesAndProfileView';
import { HomeView } from './components/HomeView';
import { Navbar } from './components/Navbar';
import { OrderTrackingView } from './components/OrderTrackingView';
import { PortalsView } from './components/PortalsView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { RestaurantModal } from './components/RestaurantModal';
import { AppProvider, useApp } from './context/AppContext';

function AppShell() {
  const {
    activeSection,
    setActiveSection,
    setActivePortal,
    toastMessage,
    error,
    refreshCatalog,
  } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#141413]">
      <Navbar />

      {error && (
        <div
          role="alert"
          className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-4"
        >
          <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-between gap-4 text-xs text-[#991B1B]">
            <span>{error}</span>
            <button
              type="button"
              onClick={refreshCatalog}
              className="font-semibold underline cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeSection}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeSection === 'home' && <HomeView />}
            {activeSection === 'explore' && <ExploreView />}
            {activeSection === 'orders' && <OrderTrackingView />}
            {activeSection === 'favorites' && <FavoritesView />}
            {activeSection === 'profile' && <ProfileView />}
            {activeSection === 'portals' && <PortalsView />}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="hidden md:block border-t border-[#E6E4DF] bg-white">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#615F59]">
          <p>
            <span className="font-display font-bold text-[#141413]">Tamu</span>
            {' · '}Curated Kenyan Culinary Delivery · Nairobi · Mombasa · Kisumu
          </p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => {
                setActivePortal('restaurant');
                setActiveSection('portals');
              }}
              className="hover:text-[#141413] cursor-pointer"
            >
              Restaurant Portal
            </button>
            <button
              type="button"
              onClick={() => {
                setActivePortal('rider');
                setActiveSection('portals');
              }}
              className="hover:text-[#141413] cursor-pointer"
            >
              Rider App
            </button>
            <button
              type="button"
              onClick={() => {
                setActivePortal('admin');
                setActiveSection('portals');
              }}
              className="hover:text-[#141413] cursor-pointer"
            >
              Admin Console
            </button>
          </div>
        </div>
      </footer>

      {/* Modals & Drawers */}
      <RestaurantModal />
      <ProductDetailModal />
      <CartDrawer />
      <CheckoutModal />

      {/* Subtle Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-medium shadow-lg border border-[#2D2C29] whitespace-nowrap"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <AppShell />
      </AppProvider>
    </MotionConfig>
  );
}
