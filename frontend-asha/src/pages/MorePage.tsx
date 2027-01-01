import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRightLeft, Award, Bell, Calculator, ChevronRight, LogOut, MessageCircle, ShieldAlert, UserCircle, Users, WifiOff, PlusCircle } from 'lucide-react';
import { clearAuth, getStoredAuth } from '../lib/api';
import { Card } from '../components/ui';

export function MorePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const auth = getStoredAuth();

  const items = [
    { to: '/profile', title: t('navProfile', 'Profile'), desc: t('profileDesc', 'Contact info, password, language & monthly summary'), icon: UserCircle },
    { to: '/notifications', title: t('navNotifications', 'Alerts & Notifications'), desc: t('notificationsDesc', 'De-identified monitoring alerts & acknowledge'), icon: Bell },
    { to: '/events/new', title: t('navAddEvent'), desc: t('addEventTitle'), icon: PlusCircle },
    { to: '/referrals', title: t('navReferrals'), desc: t('referralsTitle'), icon: ArrowRightLeft },
    { to: '/households', title: t('navHouseholds'), desc: t('householdsTitle'), icon: Users },
    { to: '/counseling', title: t('navCounseling'), desc: t('counselingTitle'), icon: Calculator },
    { to: '/community', title: 'Community Liaison', desc: 'Counseling scripts & tribal dialect status', icon: MessageCircle },
    { to: '/incentives', title: 'Incentive Ledger', desc: 'Monthly earned activities (illustrative rates)', icon: Award },
    { to: '/queue', title: 'Offline Queue & SMS', desc: 'Pending packets & coded SMS fallback links', icon: WifiOff },
    { to: '/limits', title: 'Safety & Limits', desc: 'What this system does NOT do', icon: ShieldAlert },
  ];

  const handleLogout = () => {
    clearAuth();
    navigate('/login');
  };

  return (
    <div className="space-y-6">
      <h1 className="ss-heading-accent font-heading text-[28px] font-bold text-ink">
        {t('tabMore', 'More')}
      </h1>

      {/* Profile card */}
      {auth && (
        <Card className="p-5 flex items-center gap-4">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand-tint text-brand shrink-0">
            <UserCircle className="h-7 w-7" />
          </div>
          <div className="min-w-0">
            <div className="font-heading text-lg font-bold text-ink truncate">{auth.name}</div>
            <div className="text-sm text-ink-secondary">
              {auth.role} · {auth.village} · {auth.phc}
            </div>
          </div>
        </Card>
      )}

      {/* Navigation list */}
      <Card className="divide-y divide-border overflow-hidden">
        {items.map(({ to, title, desc, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="ss-transition flex min-h-[64px] items-center justify-between gap-4 px-5 py-4 hover:bg-surface"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-control bg-brand-tint text-brand shrink-0">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-semibold text-ink">{title}</div>
                <div className="text-sm text-ink-secondary truncate">{desc}</div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 text-ink-secondary shrink-0" />
          </Link>
        ))}
      </Card>

      {/* Sign out */}
      <button
        type="button"
        onClick={handleLogout}
        style={{ backgroundColor: 'var(--asha-surface)', borderColor: 'var(--asha-border)' }}
        className="ss-transition flex min-h-[52px] w-full items-center justify-center gap-2 rounded-card border px-4 font-semibold text-brand hover:bg-brand-tint shadow-card"
      >
        <LogOut className="h-5 w-5" />
        {t('logout')}
      </button>
    </div>
  );
}
