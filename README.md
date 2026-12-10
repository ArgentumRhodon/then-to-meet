<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="static/brand/wordmark-on-dark.png" />
    <img src="static/brand/wordmark-on-light.png" alt="ThenToMeet" width="480" />
  </picture>
</h1>

<p align="center">
  Find a time that works for everyone.<br />
  <a href="https://www.then2meet.com/"><strong>Open ThenToMeet</strong></a>
</p>

ThenToMeet is a scheduling poll. Everyone marks when they're free, and it tells you the best times to meet. Start a new event, or bring in a When2Meet poll you already have.

## How it works

1. **Create an event.** Pick the dates (or days of the week) and the hours you're choosing between. Already have a When2Meet poll? Paste its link to import it.
2. **Share the link.** Anyone with the link can add their name and mark the times they're free.
3. **Pick a time.** ThenToMeet ranks the times that work and shows who can make each one.

## What it does

- **Finds the best times** for meetings from 30 minutes to 3 hours. If no time works for everyone, it shows who is the one person in the way.
- **Plans repeating meetings**, two or three times a week on a steady schedule like Mon/Wed/Fri or Tue/Thu.
- **Knows who has to be there.** Mark people as required, optional, or skipped, and the rankings follow.
- **Saves groups.** Save a team once, then see just that team's overlap with one click.
- **Shows everyone's times at a glance.** The stronger the color, the more people are free. Click any time to see who can and can't make it.
- **Works across timezones.** View any event in any timezone.
- **Keeps up with responses.** See who is new or changed their times since your last visit, and copy a ready-made reminder for people who haven't added times yet.
- **Is easy to share.** Send a link with a preview in Slack, Discord, and iMessage, copy a text summary, or add the meeting to Google Calendar or any calendar app.

## Good to know

- **Do I need an account?** Only to create or import an event, by signing in with Google. Adding your times takes just the link and your name.
- **What happens to my When2Meet poll?** Nothing. Importing makes a copy, and the original stays as it is. The event's owner can bring in newer responses later with **Update from When2Meet**.
- **Can someone else change my times?** You can set a password when you first add your name. After that, changing your times takes the password.
- **Does it work on my phone?** Yes. It also has light and dark themes, works from the keyboard and with screen readers, and uses colors chosen to read well for every kind of color vision.
- **What about my data?** See the [privacy page](https://www.then2meet.com/privacy).

ThenToMeet is not affiliated with When2Meet.

## For developers

ThenToMeet is built with SvelteKit, Tailwind CSS, and Firebase. To run it locally you need Node 22.12 or newer:

```
npm install
npm run dev
```

Without Firebase settings only the demo event opens. Setup, the project layout, the data model, and tests are covered in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
