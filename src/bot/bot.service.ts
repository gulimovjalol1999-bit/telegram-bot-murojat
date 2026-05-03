import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Bot, BotDocument } from "./entities/bot.entity";
import { Model } from "mongoose";
import TelegramBot from "node-telegram-bot-api";

@Injectable()
export class BotService {
  private sessions = new Map<
    number,
    {
      answer: number;
      count: number;
      correct: number;
      active: boolean;
    }
  >();

  private generateQuestion() {
    const a = Math.floor(Math.random() * 10);
    const b = Math.floor(Math.random() * 10);

    return {
      question: `${a} + ${b} = ?`,
      answer: a + b,
    };
  }

  private bot: TelegramBot;
  private teacherId: number = Number(process.env.TEACHER_ID as string);

  private selectedStudent: Map<number, number> = new Map()

  constructor(@InjectModel(Bot.name) private botModel: Model<BotDocument>) {
    this.bot = new TelegramBot(process.env.BOT_TOKEN as string, {
      polling: true,
      // webHook: true
    });

    this.bot.setMyCommands([
      { command: "/start", description: "royxatdan otish" },
      { command: "/amallar", description: "bot amallari" },
      { command: "/test", description: "Matematik amallar" },
    ]);

    // test
    this.bot.onText(/\/test/, (msg) => {
      const chatId: number = msg.chat.id;

      const { question, answer } = this.generateQuestion();

      this.sessions.set(chatId, {
        answer,
        count: 1,
        correct: 0,
        active: true,
      });

      this.bot.sendMessage(chatId, `1/10\n${question}`);
    });

    // start
    this.bot.onText(/\/start/, async (msg) => {
      const chatId: number = msg.chat.id;

      const foundedStudent = await this.botModel.findOne({ chatId });

      if (!foundedStudent) {
        await this.botModel.create({ chatId, name: msg.from?.first_name });
        this.bot.sendMessage(chatId, "Siz botdan ro'yxatdan o'tdingiz");
        return;
      } else {
        this.bot.sendMessage(chatId, "Siz botdan foydalanishingiz mumkin");
        return;
      }
    });

    // amallar
    this.bot.onText(/\/amallar/, (msg) => {
      const chatId: number = msg.chat.id;

      this.bot.sendMessage(chatId, "Amallar", {
        reply_markup: {
          keyboard: [
            [
              {text: "payment"}
            ],
            [
              {text: "photo"}
            ],
            [
              { text: "contact", request_contact: true },
              { text: "location", request_location: true },
            ],
          ],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      });
    });

    // students list
    this.bot.onText(/\/students/, async (msg) => {
      const chatId: number = msg.chat.id;

      if (chatId !== this.teacherId) {
        this.bot.sendMessage(chatId, "Bu amal oqituvchi uchun")
        return
      }

      await this.studentsList()
    })

    this.bot.on("callback_query", async (query) => {

      const data = query.data

      if (data?.startsWith("selected:")) {
        const studentId: number = Number(data.split(":")[1])

        this.selectedStudent.set(this.teacherId, studentId)
        this.bot.answerCallbackQuery(query.id)
        this.bot.sendMessage(this.teacherId, "O'quvchi tanlandi xabar yozing yoki /bekor buyrugi orqali bekor qiling", {
          reply_markup: {
            inline_keyboard: [
              [
                {text: "bekor qilish", callback_data: "cancel:" + studentId}
              ]
            ]
          }
        })

      }

    })

    this.bot.on("callback_query", async (query) => {
      const data = query.data

      if (data?.startsWith("cancel:")) {
        this.selectedStudent.delete(this.teacherId)
        this.bot.answerCallbackQuery(query.id)
        this.bot.sendMessage(this.teacherId, "boshqa oquvchi tanlash", {
          reply_markup: {
            inline_keyboard: [
              [
                {text: "boshqa oquvchi tanlash", callback_data: "show_student"}
              ]
            ]
          }
        })

      }

    })

    //show_student
    this.bot.on("callback_query", async (query) => {
      const data = query.data

      if (data?.startsWith("show_student")) {
        this.bot.answerCallbackQuery(query.id)

        await this.studentsList()

      }

    })

    // message
    this.bot.on("message", (msg) => {
      const chatId: number = msg.chat.id;
      const name: string = msg.from?.first_name as string;

      if (!msg.text) return

      if (msg.text === "payment") {
        this.bot.sendInvoice(chatId,
          "Jarima",
          "Darsga kechikganlik uchun jarima",
          "123",
          process.env.PAYMENT_TOKEN as string,
          "UZS",
          [
            {
              label: "Jarima",
              amount: 20000000
            }
          ],
          {
            need_phone_number: true,
            need_shipping_address: true,
            need_name: true,
            need_email: true
          }
        )
      }

      if (msg.text === "photo") {
        this.bot.sendPhoto(chatId, "https://www.google.com/imgres?q=images&imgurl=https%3A%2F%2Fimg.freepik.com%2Ffree-photo%2Fcloseup-shot-beautiful-butterfly-with-interesting-textures-orange-petaled-flower_181624-7640.jpg%3Fsemt%3Dais_hybrid%26w%3D740%26q%3D80&imgrefurl=https%3A%2F%2Fwww.freepik.com%2Ffree-photos-vectors%2Fimageries&docid=e5xGBz-uH7kcjM&tbnid=SeMV_qAWkGBtaM&vet=12ahUKEwjDz8jnspuUAxXlLBAIHc1wMUgQnPAOegQIERAB..i&w=740&h=491&hcb=2&ved=2ahUKEwjDz8jnspuUAxXlLBAIHc1wMUgQnPAOegQIERAB", {
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: "sotib olish",
                  callback_data: "123"
                }
              ]
            ]
          },
          has_spoiler: true,
          parse_mode: "HTML",
          caption: "<b>Sinov</b>"
        })
        return
      }

      const session = this.sessions.get(chatId);

      if (session?.active && msg.text && !isNaN(Number(msg.text))) {
        const userAnswer = Number(msg.text);

        if (userAnswer === session.answer) {
          session.correct++;
        }

        if (session.count === 10) {
          this.bot.sendMessage(
            chatId,
            `✅ Test tugadi!\nNatija: ${session.correct}/10`,
          );
          session.active = false;
          return;
        }

        const { question, answer } = this.generateQuestion();

        session.answer = answer;
        session.count++;

        this.bot.sendMessage(chatId, `${session.count}/10\n${question}`);
        return;
      }

      if (msg.video_note) {
        this.bot.sendMessage(this.teacherId, name);
        this.bot.sendVideoNote(this.teacherId, msg.video_note.file_id);
      }

      if (msg.voice && msg.reply_to_message) {
        const studentId: number = Number(
          msg.reply_to_message.text?.split(" ")[1],
        );
        this.bot.sendVoice(studentId, msg.voice.file_id);
      } else if (msg.voice) {
        this.bot.sendVoice(this.teacherId, msg.voice.file_id);
      }

      if (msg.audio) {
        this.bot.sendAudio(this.teacherId, msg.audio.file_id);
      }

      if (msg.location) {
        this.bot.sendMessage(this.teacherId, name);
        this.bot.sendLocation(
          this.teacherId,
          msg.location.latitude,
          msg.location.longitude,
        );
        return;
      }

      if (msg.contact) {
        this.bot.sendMessage(this.teacherId, name);
        this.bot.sendContact(this.teacherId, msg.contact.phone_number, name);
        return;
      }

      let commands = ["/start", "/amallar", "/test", "/students"].includes(msg.text)

      if(commands) return

      // student
      if (
        chatId !== this.teacherId &&
        msg.text
      ) {
        this.bot.sendMessage(
          this.teacherId,
          `chatId: ${chatId} ismi: ${name} ${msg.text}`,
        );
        return;
      }

      if (
        chatId === this.teacherId &&
        msg.text &&
        msg.reply_to_message
      ) {
        const studentId: number = Number(
          msg.reply_to_message.text?.split(" ")[1],
        );
        this.bot.sendMessage(studentId, `${msg.text}`);
      }

      if (msg.text && chatId === this.teacherId) {
        const studentId = this.selectedStudent.get(this.teacherId)

        if (studentId) {
          this.bot.sendMessage(studentId, msg.text)
          return
        }

      }
    });
  }

  async studentsList() {
  try {
    const students = await this.botModel.find();

    const buttons = students.map((e) => [
      {
        text: e.name,
        callback_data: `selected:${e.chatId}`,
      },
    ]);

    await this.bot.sendMessage(
      this.teacherId,
      "Royxatdan otgan talabalar royxati",
      {
        reply_markup: {
          inline_keyboard: buttons,
        },
      },
    );
  } catch (err) {
    console.error(err);
  }
}
}

// ////////////////////////////////////////////////////////

// import { Injectable } from "@nestjs/common";
// import { InjectModel } from "@nestjs/mongoose";
// import { Bot, BotDocument } from "./entities/bot.entity";
// import { Model } from "mongoose";
// import TelegramBot from "node-telegram-bot-api";

// type Session = {
//   step: "PHONE" | "LOCATION" | "READY";
// };

// @Injectable()
// export class BotService {
//   private bot: TelegramBot;
//   private sessions = new Map<number, Session>();

//   private products = {
//     drinks: [
//       {
//         id: "cola",
//         name: "Coca Cola",
//         price: 10000,
//         image: "https://picsum.photos/400/300",
//         composition: "Suv, shakar, gaz",
//       },
//       {
//         id: "pepsi",
//         name: "Pepsi",
//         price: 9000,
//         image: "https://picsum.photos/401/300",
//         composition: "Suv, shakar, gaz",
//       },
//     ],
//     food: [
//       {
//         id: "burger",
//         name: "Burger",
//         price: 25000,
//         image: "https://picsum.photos/402/300",
//         composition: "Go'sht, non, pomidor",
//       },
//     ],
//     dessert: [
//       {
//         id: "cake",
//         name: "Cake",
//         price: 18000,
//         image: "https://picsum.photos/403/300",
//         composition: "Un, krem, shakar",
//       },
//     ],
//   };

//   constructor(@InjectModel(Bot.name) private botModel: Model<BotDocument>) {
//     this.bot = new TelegramBot(process.env.BOT_TOKEN as string, {
//       polling: true,
//     });

//     this.registerHandlers();
//   }
//   private registerHandlers() {
//     this.bot.onText(/\/start/, async (msg) => {
//       const chatId = msg.chat.id;

//       this.sessions.set(chatId, { step: "PHONE" });

//       await this.bot.sendMessage(
//         chatId,
//         `Salom ${msg.from?.first_name}, telefon raqamingizni yuboring`,
//         {
//           reply_markup: {
//             keyboard: [[{ text: "📱 Telefon raqam", request_contact: true }]],
//             resize_keyboard: true,
//             one_time_keyboard: true,
//           },
//         },
//       );
//     });

//     this.bot.on("message", async (msg) => {
//       const chatId = msg.chat.id;
//       const session = this.sessions.get(chatId);

//       if (!session) return;

//       if (session.step === "PHONE" && msg.contact) {
//         this.sessions.set(chatId, { step: "LOCATION" });

//         await this.bot.sendMessage(chatId, "Location yuboring", {
//           reply_markup: {
//             keyboard: [[{ text: "📍 Location", request_location: true }]],
//             resize_keyboard: true,
//             one_time_keyboard: true,
//           },
//         });

//         return;
//       }

//       if (session.step === "LOCATION" && msg.location) {
//         this.sessions.set(chatId, { step: "READY" });

//         await this.showMainMenu(chatId);
//         return;
//       }

//       if (session.step !== "READY") return;

//       if (msg.text === "🥤 Ichimliklar") {
//         await this.showProducts(chatId, "drinks");
//       }

//       if (msg.text === "🍔 Yeguliklar") {
//         await this.showProducts(chatId, "food");
//       }

//       if (msg.text === "🍰 Shirinliklar") {
//         await this.showProducts(chatId, "dessert");
//       }
//     });

//     this.bot.on("callback_query", async (query) => {
//       const chatId = query.message?.chat.id;
//       const data = query.data;

//       if (!chatId || !data) return;

//       if (data.startsWith("product:")) {
//   const parts = data.split(":");

//   if (parts.length !== 3) {
//     await this.bot.answerCallbackQuery(query.id);
//     return;
//   }

//   const [, category, id] = parts;

//   const categoryProducts =
//     this.products[category as "drinks" | "food" | "dessert"];

//   if (!categoryProducts) {
//     await this.bot.answerCallbackQuery(query.id);
//     return;
//   }

//   const product = categoryProducts.find((p) => p.id === id);

//   if (!product) {
//     await this.bot.answerCallbackQuery(query.id);
//     return;
//   }

//   await this.bot.sendPhoto(chatId, product.image, {
//     caption:
//       `🍽 ${product.name}\n` +
//       `💰 ${product.price} so'm\n` +
//       `🧪 Tarkibi: ${product.composition}`,
//     reply_markup: {
//       inline_keyboard: [
//         [
//           {
//             text: "🛒 Buyurtma berish",
//             callback_data: `order:${category}:${product.id}`,
//           },
//         ],
//         [
//           {
//             text: "⬅️ Orqaga",
//             callback_data: `back:${category}`,
//           },
//         ],
//       ],
//     },
//   });

//   await this.bot.answerCallbackQuery(query.id);
//   return;
// }

//       if (data.startsWith("back:")) {
//         const [, category] = data.split(":");

//         await this.showProducts(
//           chatId,
//           category as "drinks" | "food" | "dessert",
//         );

//         await this.bot.answerCallbackQuery(query.id);
//         return;
//       }

//       if (data.startsWith("order:")) {
//         const [, category, id] = data.split(":");

//         await this.bot.sendMessage(chatId, "Tanlang", {
//           reply_markup: {
//             inline_keyboard: [
//               [
//                 {
//                   text: "🛒 Savatga qo'shish",
//                   callback_data: "noop",
//                 },
//               ],
//               [
//                 {
//                   text: "➕ Yana mahsulot tanlash",
//                   callback_data: `back:${category}`,
//                 },
//               ],
//               [
//                 {
//                   text: "❌ Bekor qilish",
//                   callback_data: `cancel:${category}`,
//                 },
//               ],
//             ],
//           },
//         });

//         await this.bot.answerCallbackQuery(query.id);
//         return;
//       }

//       if (data.startsWith("cancel:")) {
//         const [, category] = data.split(":");

//         await this.bot.sendMessage(chatId, "Buyurtma bekor qilindi");

//         await this.showProducts(
//           chatId,
//           category as "drinks" | "food" | "dessert",
//         );

//         await this.bot.answerCallbackQuery(query.id);
//         return;
//       } 
//     });
//   }

//   private async showMainMenu(chatId: number) {
//     await this.bot.sendMessage(chatId, "Menu tanlang", {
//       reply_markup: {
//         keyboard: [
//           [{ text: "🥤 Ichimliklar" }],
//           [{ text: "🍔 Yeguliklar" }],
//           [{ text: "🍰 Shirinliklar" }],
//         ],
//         resize_keyboard: true,
//         one_time_keyboard: true,
//       },
//     });
//   }

//   private async showProducts(
//     chatId: number,
//     category: "drinks" | "food" | "dessert",
//   ) {
//     const products = this.products[category];

//     const buttons = products.map((p) => [
//       {
//         text: `${p.name} - ${p.price} so'm`,
//         callback_data: `product:${category}${p.id}`,
//       },
//     ]);

//     await this.bot.sendMessage(chatId, "Mahsulotlar", {
//       reply_markup: {
//         inline_keyboard: buttons,
//       },
//     });
//   }
// }
