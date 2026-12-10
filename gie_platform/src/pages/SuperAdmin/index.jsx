import React, { Component } from "react";
import { Outlet } from "react-router-dom";
import "../../styles/crm.css";
import "../../styles/components.css";

class SuperAdminErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-800">
          <p className="m-0 font-bold">Cette page a rencontré une erreur.</p>
          <p className="m-0 mt-2 font-medium">
            {this.state.error?.message || "Erreur de rendu inattendue."}
          </p>
          <button
            type="button"
            className="mt-4 inline-flex h-8 cursor-pointer items-center rounded-md border-0 bg-[#557C91] px-3 text-xs font-semibold text-white"
            onClick={() => {
              this.setState({ error: null });
              window.location.reload();
            }}
          >
            Recharger la page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function SuperAdminIndex() {
  return (
    <SuperAdminErrorBoundary>
      <Outlet />
    </SuperAdminErrorBoundary>
  );
}
