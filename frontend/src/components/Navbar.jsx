import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useUI } from '../context/UIContext';
import { Menu, X, User, LogOut, MessageCircle } from 'lucide-react';

/* ============================================================
   VyomAcre — Navbar (glass edition)
   - Top of page: transparent, blends into the page
   - On scroll: shrinks into a floating rounded glass bar
     (frosted blur — content glides past behind it)
   - Green/black theme to match the landing page
   ============================================================ */

const Navbar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { openChatbot } = useUI();
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const [authState, setAuthState] = useState(() => {
    const token = localStorage.getItem('vyomacre_token');
    let user = null;

    try {
      const savedUser = localStorage.getItem('vyomacre_user');

      if (savedUser) {
        user = JSON.parse(savedUser);
      }
    } catch (error) {
      console.error('Failed to parse vyomacre_user from localStorage:', error);
      user = null;
    }

    return {
      isLoggedIn: Boolean(token),
      user,
    };
  });

  useEffect(() => {
    const token = localStorage.getItem('vyomacre_token');
    let user = null;

    try {
      const savedUser = localStorage.getItem('vyomacre_user');

      if (savedUser) {
        user = JSON.parse(savedUser);
      }
    } catch (error) {
      user = null;
    }

    setAuthState({
      isLoggedIn: Boolean(token),
      user,
    });
  }, [location.pathname]);

  // Glass pill appears once the page starts scrolling
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isLoggedIn = authState.isLoggedIn;
  const user = authState.user;

  const firstName =
    user?.name && typeof user.name === 'string'
      ? user.name.trim().split(' ')[0]
      : 'User';

  const handleLogout = () => {
    localStorage.removeItem('vyomacre_token');
    localStorage.removeItem('vyomacre_user');
    localStorage.removeItem('vyomacre_owner');

    setAuthState({
      isLoggedIn: false,
      user: null,
    });

    setIsOpen(false);
    navigate('/login');
  };

  const navLinks = [
    { name: 'Home', path: '/' },
    // The map is where a solar developer starts — name it after them.
    { name: 'For solar businesses', path: '/properties' },
  ];
  if (isLoggedIn && user?.role === 'owner') {
    navLinks.push(
      { name: 'Owner Dashboard', path: '/owner-dashboard' },
      { name: 'Owner Inbox', path: '/owner-inbox' }
    );
  }
  if (isLoggedIn && user?.role === 'seeker') {
    navLinks.push({
      name: 'Seeker Dashboard',
      path: '/seeker-dashboard',
    });
  }
  if (isLoggedIn && user?.role === 'admin') {
    navLinks.push({ name: 'Admin Panel', path: '/admin' });
  }

  return (
    <nav className="no-print sticky top-0 z-[1100]">
      <style>{`
@keyframes vyorbit { to { transform: rotate(360deg); } }
@keyframes vyorbitrev { to { transform: rotate(-360deg); } }
.vy-orbit { animation: vyorbit 7s linear infinite; }
.vy-orbit-rev { animation: vyorbitrev 10.5s linear infinite; }
`}</style>
      {/* Wrapper — floating margins always, so content scrolls past on all sides */}
      <div className="px-3 pt-2.5 sm:px-4">
        {/* The bar — always a rounded liquid-glass pill; deepens as you scroll */}
        <div
          className={
            'mx-auto max-w-7xl overflow-hidden border backdrop-saturate-150 transition-all duration-500 ' +
            // a fully rounded pill turns into a giant blob when the mobile menu
            // opens, so the radius relaxes while it is open
            (isOpen ? 'rounded-[26px] ' : 'rounded-full ') +
            (scrolled
              ? // scrolled: the glass bar pops out and stays
                'border-[#1C2A22]/60 bg-[#0A1410]/40 backdrop-blur-2xl shadow-[0_18px_50px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)]'
              : // top of the page: invisible container, only the contents show
                'border-transparent bg-transparent shadow-none backdrop-blur-0')
          }
        >
          <div className="flex items-center justify-between px-3.5 py-2 sm:px-5 sm:py-2.5">
            <Link
              to="/"
              className="group flex items-center gap-2.5"
              onClick={() => setIsOpen(false)}
            >
              {/* Logo mark — roof (green dot) with satellites orbiting it */}
              <span className="relative flex h-8 w-8 flex-none items-center justify-center">
                {/* the roof */}
                <span className="h-3 w-3 rounded-full bg-[#00E585] shadow-[0_0_10px_rgba(0,229,133,0.7)]" />
                {/* orbit ring 1 + satellite */}
                <span className="absolute inset-0 rounded-full border border-[#00E585]/35" />
                <span className="vy-orbit absolute inset-0">
                  <span className="absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F4F8F5] shadow-[0_0_6px_rgba(244,248,245,0.9)]" />
                </span>
                {/* orbit ring 2 (tilted) + satellite, opposite direction */}
                <span className="absolute inset-0" style={{ transform: 'rotate(60deg)' }}>
                  <span className="absolute inset-0 rounded-full border border-[#00E585]/20" />
                  <span className="vy-orbit-rev absolute inset-0">
                    <span className="absolute left-1/2 top-0 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#00E585] shadow-[0_0_6px_rgba(0,229,133,0.9)]" />
                  </span>
                </span>
              </span>
              <span
                className="text-xl font-bold tracking-tight text-[#E8894E] transition-transform duration-300 group-hover:scale-[1.02]"
                style={{ fontFamily: "'Space Grotesk', Inter, system-ui, sans-serif" }}
              >
                <span className="text-[#E8894E]">Vyom</span><span className="text-[#00E585]">Acre</span>
              </span>
            </Link>

            {/* Desktop */}
            <div className="hidden items-center gap-1.5 md:flex">
              {navLinks.map((link) => {
                const active = location.pathname === link.path;

                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    className={
                      'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ' +
                      (active
                        ? 'text-[#F4F8F5]'
                        : 'text-[#93A096] hover:text-[#F4F8F5]')
                    }
                  >
                    {link.name}
                  </Link>
                );
              })}

              {isLoggedIn ? (
                <div className="ml-3 flex items-center gap-3 border-l border-[#1C2A22] pl-4">
                  <Link
                    to="/settings"
                    className="text-sm font-medium text-[#93A096] transition-colors hover:text-[#F4F8F5]"
                    title="Account settings"
                  >
                    Hi, {firstName}
                  </Link>

                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-2 rounded-full border border-[#24352B] px-3.5 py-1.5 text-sm font-medium text-[#D7E2DA] transition-colors hover:border-red-500/50 hover:text-red-400"
                  >
                    <LogOut size={15} />
                    Logout
                  </button>
                </div>
              ) : (
                <div className="ml-3 flex items-center gap-2.5 border-l border-[#1C2A22] pl-4">
                  <Link
                    to="/login"
                    className="rounded-full border border-[#24352B] px-4 py-1.5 text-sm font-medium text-[#D7E2DA] transition-colors hover:border-[#00E585]/50 hover:text-[#00E585]"
                  >
                    Login
                  </Link>
                  <Link
                    to="/signup"
                    className="flex items-center gap-2 rounded-full bg-[#00E585] px-4 py-1.5 text-sm font-semibold text-[#04160C] transition hover:brightness-110"
                  >
                    <User size={15} />
                    Sign up
                  </Link>
                </div>
              )}
            </div>

            {/* Phone: the chat launcher lives here, not floating over the text */}
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                openChatbot();
              }}
              aria-label="Chat with Vyom AI assistant"
              className="mr-1 flex h-11 w-11 items-center justify-center rounded-full text-[#D7E2DA] transition-colors hover:text-[#F4F8F5] md:hidden"
            >
              <MessageCircle size={22} />
            </button>

            {/* Mobile toggle */}
            <button
              type="button"
              className="rounded-lg p-3 text-[#D7E2DA] md:hidden"
              onClick={() => setIsOpen((value) => !value)}
              aria-label="Toggle navigation"
            >
              {isOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>

          {/* Mobile menu — inside the glass pill */}
          {isOpen && (
            <div className="border-t border-[#1C2A22] px-3 pb-3 pt-2 md:hidden">
              <div className="flex flex-col gap-1.5">
                {navLinks.map((link) => {
                  const active = location.pathname === link.path;

                  return (
                    <Link
                      key={link.path}
                      to={link.path}
                      onClick={() => setIsOpen(false)}
                      className={
                        'rounded-xl px-3 py-2.5 text-sm font-medium ' +
                        (active
                          ? 'bg-[#00E585]/10 text-[#00E585]'
                          : 'text-[#93A096] hover:bg-[#0F1A14] hover:text-[#F4F8F5]')
                      }
                    >
                      {link.name}
                    </Link>
                  );
                })}

                {isLoggedIn ? (
                  <>
                    <div className="px-3 py-2 text-sm font-medium text-[#93A096]">
                      Hi, {firstName}
                    </div>

                    <button
                      onClick={handleLogout}
                      className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-red-400 hover:bg-[#0F1A14]"
                    >
                      <LogOut size={16} />
                      Logout
                    </button>
                  </>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <Link
                      to="/login"
                      onClick={() => setIsOpen(false)}
                      className="rounded-xl border border-[#24352B] px-3 py-2.5 text-center text-sm font-medium text-[#D7E2DA]"
                    >
                      Login
                    </Link>
                    <Link
                      to="/signup"
                      onClick={() => setIsOpen(false)}
                      className="flex items-center justify-center gap-2 rounded-xl bg-[#00E585] px-3 py-2.5 text-sm font-semibold text-[#04160C]"
                    >
                      <User size={16} />
                      Sign up
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};

export default Navbar;