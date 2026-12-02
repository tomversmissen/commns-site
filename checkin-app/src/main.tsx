import { render } from "preact";
import "@fontsource-variable/inter";
import "@fontsource-variable/inter-tight";
import "./styles/tokens.css";
import "./styles/app.css";
import { App } from "./app";

render(<App />, document.getElementById("app")!);
