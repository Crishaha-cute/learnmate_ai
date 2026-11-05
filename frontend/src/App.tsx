import { BrowserRouter } from "react-router-dom";
import { DemoProvider } from "./hooks/DemoProvider";
import { AuthProvider } from "./hooks/AuthProvider";
import { useAuth } from "./hooks/useAuth";
import { AppRoutes } from "./routes/AppRoutes";
import { PageTransition } from "./components/PageTransition";

function SessionApp() {
  const { user } = useAuth();
  return <DemoProvider key={user?.id ?? "guest"}><PageTransition /><AppRoutes /></DemoProvider>;
}
export default function App() {
  return <BrowserRouter><AuthProvider><SessionApp /></AuthProvider></BrowserRouter>;
}
