// The standalone development studio avoids loading the city and gameplay UI.
import { createRoot } from "react-dom/client";
import { CharacterLab } from "./CharacterLab.tsx";
const root = document.getElementById("root");
if (!root) throw new Error("Character Lab is missing #root.");
createRoot(root).render(<CharacterLab />);
