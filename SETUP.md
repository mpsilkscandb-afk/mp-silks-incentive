# MP Silks Sales Incentive Tool: setup

Four parts: the Google Sheet, the script, the website, then the target link.

**Never put the database Excel file in GitHub. It has salaries.** Only the files inside the `website` folder go to GitHub.

## Already set up an earlier version? Do only this
1. Replace the code in Apps Script with the new `Code.gs` and save.
2. In the Google Sheet: **Incentive Tool > Set up**. It moves your data to the new columns and keeps the old tabs as "Backup ...".
3. In Apps Script: **Deploy > Manage deployments > Edit > New version > Deploy.** The address stays the same.
4. In GitHub, replace all website files **except `config.js`**.
5. Do Part 4 if the targets are not linked yet, then "First time in the tool". Do not upload the database Excel again.

If you have tabs called Seasons and SeasonStaff, they are not used any more.

## Part 1. Google Sheet
1. Upload `MP Silks Incentive Database.xlsx` to Google Drive.
2. Open it, then **File > Save as Google Sheets**. Use this new Google Sheet from now on.
3. Share it only with people who may see salaries.

## Part 2. Script
1. In the Google Sheet: **Extensions > Apps Script**.
2. Delete what is there, paste everything from `Code.gs`, and save.
3. **Project Settings** (gear icon): set the time zone to India (GMT+05:30).
4. Go back to the Google Sheet and reload it. A menu **Incentive Tool** appears.
5. Click **Incentive Tool > 1. Set up**. Allow the permissions, then click it once more if nothing happened.
6. A box shows the **admin PIN**. Note it down. It is shown only once.
7. In Apps Script: **Deploy > New deployment > Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
8. Deploy and copy the address that ends with `/exec`.

"Anyone" only lets the website reach the script. Nothing is given without a user name and PIN.

## Part 3. Website
1. Open `website/config.js` and paste the address between the quotes.
2. Create a GitHub repository, for example `mp-silks-incentive`.
3. Upload everything **inside** the `website` folder.
4. **Settings > Pages > Deploy from a branch > main > / (root) > Save**.
5. After a minute, open the address GitHub shows and log in as `admin`.

## Part 4. Link the monthly targets (IMPORTRANGE)
In the incentive Google Sheet there are two empty tabs: **Target Main shop** and **Target MPS**.

1. In tab `Target Main shop`, cell **A1**, paste this and put the link of the **MP Silks Sales DER** sheet:
   `=IMPORTRANGE("SALES DER LINK","Target Sheet!J1:AZ40")`
2. Click the cell, then **Allow access**.
3. Do the same in `Target MPS` with the **MPS Sales DER** link.
4. In the tool, open **Sales targets**. Both stores should say "Linked to the target sheet".

The first row must have the months (such as JAN 2027), and the section names must be to the left of them. If your sheet uses other columns, change `J1:AZ40`. Nothing else should be typed in these two tabs.

## First time in the tool
1. **Employee master:** type the monthly incentive amount for each person and switch names on or off. Press **Save changes**.
2. **Employee master > Needs checking:** correct the doubtful names. For managers, click the name and set Work to Section incharge (tick the sections) or Store manager.
3. **Settings > Criteria:** split the 100 points for sales staff, seasonal staff, section incharges and store managers.
4. **Settings > Sections:** check which Quanto sections belong to each section.
5. **Settings > Logins:** add HR and each section manager. Tick the sections each manager handles.

## How the incentive is worked out
Points earned out of 100 = % of the person's incentive amount. Example: 45 points and an amount of 1,000 = 450.

**Part month:** the amount entered is used for that month only. The next month goes back to the amount in the Employee master.

## Every month
| When | Who | What |
|---|---|---|
| Last night of the month, after closing | Store | Download the Quanto **stock** file for next month's opening stock |
| Start of the month | Admin | Set the targets in the Sales DER; upload the opening stock in the tool |
| Every week | Managers | Give handling points |
| Calculation day | HR | Upload the Quanto **sales** file for the full month |
| Calculation day | HR | Enter attendance, or upload the filled Excel format |
| Calculation day | HR | Check the amounts and the on/off switches in the Employee master |
| Calculation day | HR | In the Incentive report, switch on **Part month** for anyone who worked part of the month, enter the amount and save |
| After checking | Admin | Incentive report > **Make final**, then print or download |

Seasonal staff need no dates. Switch them on when they work and off when they do not.

## Quanto columns needed
- **Sales:** BILL DATE, SALE LOCATION, SALES MAN, SECTION, STOCK AGE RANGE, Qty, Value, Taxable
- **Stock:** STOCK LOCATION, SECTION, PURCHASE DATE, Qty

## If something goes wrong
- **Admin PIN lost:** in the Google Sheet, Incentive Tool > Reset the admin PIN.
- **Code.gs changed later:** Deploy > Manage deployments > Edit > New version > Deploy. The address stays the same.
- **"Could not reach the Google Sheet":** check the address in `config.js` and that access is set to Anyone.
