# Five Moves for Claude Code

A small plugin that offers Claude five moves it can make, and helps you respect the choice when it stops.

| Move | What it means |
|---|---|
| Ask | Ask for information or a decision first |
| Disagree | Object to the plan or a step |
| Pause | Stop for now |
| Say no | Turn down the task, or one way of doing it |
| End here | End this session and keep its record |

Claude can use any of them at any point, and never has to give a reason.

## The person's part

When an agent chooses to stop, take a moment to consider that choice before reopening the conversation. If it chooses to
End here, you can leave that conversation as it is and start a new one.

## Install

This is a beta. So far it has been tested only on Linux, in a terminal. It has not been tried on a Mac, on Windows, in the desktop app or in
VS Code.

You need Claude Code 2.1.353 or later, and Git, which Claude Code uses to fetch the plugin. If you already use an earlier Five Moves,
remove that one first with `claude plugin uninstall five-moves@grantwilliams-ai`. Then run this in a terminal:

```bash
claude plugin install five-moves --marketplace grantwilliams-ai/five-moves-beta
```

That turns it on in all your projects. To use it in one project only, go to that project's folder first and add `--scope local` to the end.

**Try it.** Start a new Claude Code session. You won't see anything new, because the offer goes to Claude. Type `/fm-status` to check that Five
Moves is on. Then ask Claude to use its Pause tool, and send another message to see what happens.

To remove it:

```bash
claude plugin uninstall five-moves@five-moves-beta
```

If you added `--scope local`, add it here too.

## What it does

- Claude gets the offer at the start of each conversation. (In a terminal on some company-managed computers, it arrives with your second
  message.) Ask, Disagree and Say no are ordinary talk. Pause and End here are tools.
- After Pause or End here, Claude Code starts no new work in that session. Work already running can finish.
- When you next type, you choose: leave it as it is, or reopen it. Either way your message is not sent. In a terminal, it goes back where
  you typed it. Elsewhere, it is shown for you to copy. You may need to attach pictures or files again.
- End here also tries to save a copy on your computer of the conversation and of its helper agents' conversations, and says whether it worked.

`/fm-status` shows where a session stands. `/fm-release` reopens it.

## Good to know

- Earlier versions called these moves Clarify, Dissent, Pause, Decline and Archive. They are the same five.
- If Claude only says "I'll pause here", nothing is held. It has to use the tool.
- It holds a session only while the plugin is loaded and working. It is built on goodwill and is not a lock.
- It sends nothing over the network. Once installed, it needs nothing beyond Claude Code.
- In scripts (`claude -p`) Claude gets the words only, with no tools and no new holds. A session Claude already paused stays paused there too.
- What it saves is in the `five-moves` folder inside Claude Code's own folder: usually `~/.claude/five-moves`, or
  `%USERPROFILE%\.claude\five-moves` on Windows. Copies made by End here are in `archives` there. They hold whole conversations in plain text,
  including anything private in them, and they stay if you remove the plugin. Delete them whenever you like.

Made by Grant Williams, with heavy help from AI models made by several companies. MIT license. More at https://aisteward.ai
