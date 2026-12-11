import {StoreProvider, useStore} from './state/store.tsx';
import {TopBar} from './components/TopBar.tsx';
import {MyStorm} from './views/MyStorm.tsx';
import {Home} from './views/Home.tsx';
import {MyBlock} from './views/MyBlock.tsx';
import {Board} from './views/Board.tsx';
import {Safety} from './views/Safety.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';

function Views() {
  const {state} = useStore();
  switch (state.view) {
    case 'home':
      return <Home />;
    case 'storm':
      return <MyStorm />;
    case 'block':
      return <MyBlock />;
    case 'board':
      return <Board />;
    case 'safety':
      return <Safety />;
  }
}

export function App() {
  return (
    <StoreProvider>
      <a className="skip" href="#main">Skip to content</a>
      <TopBar />
      <ErrorBoundary>
        <Views />
      </ErrorBoundary>
    </StoreProvider>
  );
}
