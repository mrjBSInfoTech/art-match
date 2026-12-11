import { useEffect } from "react";
import AppRoutes from "./routes/AppRoutes";
import SingleTabLogoutNotice from "./components/common/SingleTabLogoutNotice";
import { initSingleTabSessionGuard } from "../utils/singleTabSession";

function App() {
  useEffect(() => initSingleTabSessionGuard(), []);

  return (
    <>
      <AppRoutes />
      <SingleTabLogoutNotice />
    </>
  );
}

export default App;