import { BrowserRouter } from "react-router-dom";
import { DemoProvider } from "./hooks/DemoProvider";
import { AuthProvider } from "./hooks/AuthProvider";
import { useAuth } from "./hooks/useAuth";
import { AppRoutes } from "./routes/AppRoutes";
import { PageTransition } from "./components/PageTransition";
import { LoadingScreen } from "./components/LoadingScreen";
import { ToastContainer } from "./components/ToastContainer";

function SessionApp() {
  const { user } = useAuth();
  return <DemoProvider key={user?.id ?? "guest"}><PageTransition /><AppRoutes /></DemoProvider>;
}
export default function App() {
  return <BrowserRouter><LoadingScreen /><ToastContainer /><AuthProvider><SessionApp /></AuthProvider></BrowserRouter>;
}
