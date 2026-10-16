import React, { useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ADMIN_MENU_ITEMS } from "../../constants/adminMenu";
import {
  GIE_ROLE_LABELS,
  PLATFORM_FULL_ACCESS_ROLES,
  canAccessAdminModule,
} from "../../constants/platformRoles";
import authService from "../../services/authService";
import BrandLogo from "./BrandLogo";
import SidebarItem from "./SidebarItem";

export default function AdminSidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const path = location.pathname;
  const user = authService.getUser();
  const roleLabel = GIE_ROLE_LABELS[user?.role] || "Staff GIE";

  const menuItems = useMemo(() => {
    if (!user || PLATFORM_FULL_ACCESS_ROLES.includes(user.role)) {
      return ADMIN_MENU_ITEMS;
    }
    return ADMIN_MENU_ITEMS.filter((item) =>
      canAccessAdminModule(user, item.id),
    );
  }, [user]);

  return (
    <aside className="sidebar" role="navigation" aria-label="Navigation super-admin">
      <div className="sidebar-scroll-area">
        <div className="sidebar-header">
          <BrandLogo />
        </div>

        <hr className="sidebar-separator" />

        <nav className="sidebar-nav">
          {menuItems.map((item) => (
            <SidebarItem
              key={item.id}
              icon={item.icon}
              label={item.label}
              isActive={item.match(path)}
              onClick={() => navigate(item.to)}
            />
          ))}
        </nav>

        <div className="admin-sidebar-badge">
          <span>{roleLabel}</span>
        </div>

        <div className="sidebar-footer">
          <small>© {new Date().getFullYear()} GIE Platform</small>
        </div>
      </div>
    </aside>
  );
}
