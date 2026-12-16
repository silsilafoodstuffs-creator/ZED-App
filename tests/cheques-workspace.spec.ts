import {loginAsAdmin} from "./helpers/auth";
import {test,expect} from "@playwright/test";

test("cheque workspace exposes book registration and cheque tracking without demo data",async({page})=>{
 const pageErrors:string[]=[];
 page.on("pageerror",error=>pageErrors.push(error.message));
 await loginAsAdmin(page);
 const finance=page.locator(".nav-main-toggle").filter({hasText:"الإدارة المالية"});
 if(await finance.getAttribute("aria-expanded")!=="true")await finance.click();
 const movements=page.locator(".nav-subgroup-toggle").filter({hasText:"حركات"});
 if(await movements.getAttribute("aria-expanded")!=="true")await movements.click();
 await page.locator(".nav-item").filter({hasText:"دفاتر الشيكات ومتابعتها"}).click();
 await expect(page.getByRole("heading",{name:"دفاتر الشيكات ومتابعتها"})).toBeVisible();
 await expect(page.getByText("تسجيل دفتر شيكات جديد")).toBeVisible();
 await expect(page.getByRole("button",{name:"متابعة الشيكات"})).toBeVisible();
 await page.getByRole("button",{name:"متابعة الشيكات"}).click();
 await expect(page.getByRole("button",{name:"تسجيل شيك وارد"})).toBeVisible();
 await expect(page.getByRole("columnheader",{name:"رقم الشيك"})).toBeVisible();
 expect(pageErrors).toEqual([]);
});
