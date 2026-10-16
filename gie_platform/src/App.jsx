// src/App.jsx
import AppRouter from "./router";
import RhDataBootstrap from "./components/RhDataBootstrap";

export default function App() {
  return (
    <>
      <RhDataBootstrap />
      <AppRouter />
    </>
  );
}