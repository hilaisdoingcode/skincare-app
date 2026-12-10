import { useState } from 'react';
import { StoreProvider, useStore } from './store';
import { Icon } from './components/ui';
import { Today } from './screens/Today';
import { Routine } from './screens/Routine';
import { Products } from './screens/Products';
import { More, type MorePage } from './screens/More';
import { Welcome } from './screens/Welcome';
import { CheckIn, type CheckinPage } from './screens/CheckIn';

type Tab = 'today' | 'checkin' | 'routine' | 'products' | 'more';

const TABS: { id: Tab; label: string }[] = [
  { id: 'today', label: 'היום' },
  { id: 'checkin', label: 'מעקב' },
  { id: 'routine', label: 'שגרה' },
  { id: 'products', label: 'מוצרים' },
  { id: 'more', label: 'עוד' },
];

function Shell() {
  const { data } = useStore();
  const [tab, setTab] = useState<Tab>('today');
  const [morePage, setMorePage] = useState<MorePage>('menu');
  const [checkinPage, setCheckinPage] = useState<CheckinPage>('daily');
  const [routinePage, setRoutinePage] = useState<'week' | 'plans'>('week');
  const [productToOpen, setProductToOpen] = useState<string | null>(null);

  if (!data.meta.setupDone) return <Welcome />;

  const go = (t: Tab) => {
    if (t === 'more' && tab === 'more') setMorePage('menu');
    if (t === 'routine' && tab === 'routine') setRoutinePage('week');
    setTab(t);
    window.scrollTo(0, 0);
  };

  return (
    <>
      <main className="main">
        {tab === 'today' && (
          <Today
            goBackup={() => {
              setMorePage('backup');
              go('more');
            }}
            goCheckin={(p) => {
              setCheckinPage(p);
              go('checkin');
            }}
            goPlans={() => {
              setRoutinePage('plans');
              go('routine');
            }}
            goProduct={(id) => {
              setProductToOpen(id);
              go('products');
            }}
          />
        )}
        {tab === 'checkin' && <CheckIn page={checkinPage} setPage={setCheckinPage} onSaved={() => go('today')} />}
        {tab === 'routine' && <Routine page={routinePage} setPage={setRoutinePage} />}
        {tab === 'products' && <Products openId={productToOpen} onOpened={() => setProductToOpen(null)} />}
        {tab === 'more' && <More page={morePage} setPage={setMorePage} />}
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
            <Icon name={t.id} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
