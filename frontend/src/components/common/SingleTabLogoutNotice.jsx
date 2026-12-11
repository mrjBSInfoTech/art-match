import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Alert, Slide, Snackbar } from "@mui/material";
import { consumeTabDisplacedNotice } from "../../../utils/auth.js";

function SlideTransition(props) {
  return <Slide {...props} direction="up" />;
}

export default function SingleTabLogoutNotice() {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const notice = consumeTabDisplacedNotice();
    if (notice) {
      setMessage(notice);
      setOpen(true);
    }
  }, [location.pathname]);

  const handleClose = (_event, reason) => {
    if (reason === "clickaway") return;
    setOpen(false);
  };

  if (!message) return null;

  return (
    <Snackbar
      open={open}
      autoHideDuration={5500}
      onClose={handleClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      TransitionComponent={SlideTransition}
    >
      <Alert
        onClose={handleClose}
        severity="warning"
        variant="filled"
        sx={{
          width: { xs: 300, sm: 400 },
          borderRadius: 2,
          boxShadow: "0 10px 28px rgba(15, 23, 42, 0.2)",
          fontWeight: 600,
          fontSize: 14,
        }}
      >
        {message}
      </Alert>
    </Snackbar>
  );
}
