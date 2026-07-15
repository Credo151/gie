import React from "react";
import { IconCommentMenu } from "../icons/ProjectUiIcons";

export default function TaskActivityFeed({ items }) {
  return (
    <div className="task-activity-feed">
      {items.map((item) =>
        item.type === "comment" ? (
          <article key={item.id} className="task-activity-feed__card">
            <div className="task-activity-feed__card-head">
              <img className="task-activity-feed__avatar" src={item.avatar} alt="" />
              <div className="task-activity-feed__card-meta">
                <span className="task-activity-feed__author">{item.author}</span>
                <span className="task-activity-feed__time">{item.time}</span>
              </div>
              <button type="button" className="task-activity-feed__menu" aria-label="Options">
                <IconCommentMenu />
              </button>
            </div>
            <p className="task-activity-feed__text">{item.text}</p>
          </article>
        ) : (
          <p key={item.id} className="task-activity-feed__log">
            <span className="task-activity-feed__log-time">{item.time}</span>
            {item.text}
          </p>
        )
      )}
    </div>
  );
}
