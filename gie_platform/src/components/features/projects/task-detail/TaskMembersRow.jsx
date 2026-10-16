import React from "react";

function MemberAvatar({ member }) {
  if (member.photo) {
    return <img className="task-members__avatar-img" src={member.photo} alt="" />;
  }
  return (
    <span className="task-members__avatar-fallback" style={{ background: member.bg }}>
      {member.initials}
    </span>
  );
}

export default function TaskMembersRow({ members }) {
  const visible = members.filter((m) => !m.more);

  return (
    <section className="task-members">
      <h3 className="task-members__label">Membres</h3>
      <div className="task-members__track">
        {visible.map((m, i) => (
          <span key={i} className="task-members__avatar">
            <MemberAvatar member={m} />
          </span>
        ))}
        <button type="button" className="task-members__add" aria-label="Ajouter un membre">
          +
        </button>
      </div>
    </section>
  );
}
