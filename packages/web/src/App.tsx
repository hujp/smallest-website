import { Route, Routes } from 'react-router';
import { HomePage } from './pages/HomePage';
import { LoggedInPage } from './pages/LoggedInPage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/logged-in" element={<LoggedInPage />} />
      <Route path="*" element={<HomePage />} />
    </Routes>
  );
}
