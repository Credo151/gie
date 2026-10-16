import React from "react";
import { Outlet } from "react-router-dom";
import EmployeeTopbar from "../components/navigation/EmployeeTopbar";
import "../styles/sidebar.css";
import "../styles/topbar.css";
import "../styles/mon-espace-rh.css";

export default function EmployeeLayout() {
  return (
    <div className="dashboard-layout dashboard-layout--employee dashboard-layout--employee-topnav">
      <EmployeeTopbar />

      <div className="main-content main-content--employee-topnav">
        <div className="content-area">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
