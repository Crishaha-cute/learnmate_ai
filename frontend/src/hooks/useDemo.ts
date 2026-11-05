import { useContext } from "react";
import { DemoContext } from "./DemoContext";
export function useDemo() { const value = useContext(DemoContext); if (!value) throw new Error("useDemo must be used within DemoProvider"); return value; }
