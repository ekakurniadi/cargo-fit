# CargoFit

Plan how to pack boxes into a shipping container and preview the layout in 3D.

Choose a container and enter your box sizes and quantities. CargoFit shows how much space the boxes use and how many of each type are left over.

## Plan a load

1. Start with the example on the **Load planner** page or choose **Clear** to make your own list.
2. Choose a 20 ft or 40 ft standard container, a 40 ft or 45 ft high cube, or **Custom size**. Use the inside measurements of your container in meters.
3. In **Box types**, enter the outside measurements of each box in centimeters. Give each type a unique code and color.
4. Return to **Load planner**, add the box types and quantities, then choose **Optimize load**.
5. Drag the container to rotate it. Switch to **Top** or **Side**, use the layer slider to look inside, or select a color in the legend to hide that box type.
6. Choose **Copy CSV** to copy the results into a spreadsheet.

Changes are saved automatically. Bookmark the address after your first edit to reopen the workspace. Anyone with the full link can read and edit that workspace, so keep the link private.

## How packing works

The solver runs in the browser. It tries different box orientations and loading patterns, then keeps the best valid layout it finds by packed volume. It checks the container walls, overlapping boxes and requested quantities. A box above the floor must have support under its center and at least 75% of its base.

The plan is a geometric estimate. The solver does not model weight limits, stacking strength or load restraints. Preset dimensions are examples and can vary between containers.

## Run your own copy

Use Node.js 26 and PostgreSQL on a Unix system. The repository includes the browser assets, packing libraries and PostgreSQL client. There is no package installation or build step.

Use a fresh database. As a PostgreSQL administrator, create a login role called `cargofit_app` and a database called `vso` owned by the administrator. Run these commands from the project folder.

```sh
createuser --no-superuser --no-createdb --no-createrole cargofit_app
createdb vso
psql -X -v ON_ERROR_STOP=1 -d vso -f postgres-schema.sql
```

Run the app as an unprivileged operating system user. For PostgreSQL peer authentication, use the matching system account or an approved peer mapping. The app connects to a local PostgreSQL socket. Set the application role with the VSO_PG_USER environment variable.

```sh
export SOCKET_PATH="$(mktemp -d)/cargofit.sock"
export VSO_PG_USER=cargofit_app
node server.mjs
```

Point a reverse proxy at that Unix socket to open the app in a browser. Give the proxy access to the socket and its parent directory. For a subfolder such as `/cargo`, set `APP_BASE_PATH=/cargo` before starting the server and forward the full request path. Use `VSO_PG_HOST` and `VSO_PG_PORT` to change the PostgreSQL socket directory and port.

Run `node test.mjs` to check the example load, placement rules and container presets without a database.

## Third-party software

CargoFit uses Strauteka for block and layer packing and EB-AFIT for smaller loads. The packing libraries and their licenses are in [web/engine/vendor](web/engine/vendor). License notices for the database driver are in [lib/vendor/node-postgres](lib/vendor/node-postgres). The Inter, Manrope and Lucide font licenses are in [web/assets](web/assets).
