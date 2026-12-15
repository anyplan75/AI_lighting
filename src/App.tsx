import { Navigate, Route, Routes } from 'react-router-dom';
import LiveView from './views/LiveView';
import SetupView from './views/SetupView';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LiveView />} />
      <Route path="/setup" element={<SetupView />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
