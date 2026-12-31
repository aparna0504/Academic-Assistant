"""The university's scheme for each course: its subjects by semester, with codes and credits.

The app shows it in the Syllabus section, and a new system starts with these courses and subjects.
To add whatever is missing to a system already in use, run in backend/:
    .venv/bin/python -m app.catalogue
"""
from .db import connect

MGU = "Mahatma Gandhi University, Kottayam"

# Each semester's lines are: code | name | credits | type.
# "@" starts a group, such as a choice of electives. It holds the lines up to the next "@".
# "-" marks what has nothing to study notes for, such as a project. It is listed, but isn't made a subject.
SCHEMES = {
    "BCA": {
        "university": MGU,
        "scheme": "BCA (Honours), 2024 admission onwards",
        "note": "MGU has published semesters 1 to 6 so far.",
        "links": [
            ("Semester 1", "https://cap.mgu.ac.in/SYLLABUS/FILEuofile10_09_24_09_13_29.pdf"),
            ("Semesters 3 and 4", "https://cap.mgu.ac.in/SYLLABUS/sub/FILEBCA%20(Hons)-%20Sem%203%20&%204%20Syllabus.pdf"),
            ("Semesters 5 and 6", "https://cap.mgu.ac.in/SYLLABUS/sub/6a14f545-adf2-48d1-8140-c589f15f35bd.pdf"),
            ("Semester 6, latest", "https://cap.mgu.ac.in/SYLLABUS/sub/9fd70ab1-1b89-492b-abcd-697d73dcfb28.pdf"),
            ("All MGU syllabuses and amendments", "https://cap.mgu.ac.in/mguugp/syllabus.jsp"),
        ],
        "semesters": ["""
MG1SECBCA100 | Fundamentals of Programming Using C | 4 | Skill
MG1CCRBCA100 | Digital Fundamentals | 4 | Core
MG1SECBCA101 | Software Lab in C | 2 | Lab
MG1CCRBCA101 | Discrete Mathematics | 4 | Core
MG1MDEBCA100 | Cyber Laws and Security | 3 | Multidisciplinary
- | English | 3 | Language
- | Other language | 3 | Language
""", """
MG2CCRBCA100 | Mathematics Foundation to Computer Science | 4 | Core
MG2CCRBCA101 | Data Structures | 5 | Core
MG2CCRBCA102 | Operating Systems | 4 | Core
MG2SECBCA100 | Web Technologies | 2 | Skill
MG2VACBCA100 | Indian Constitution: Legal and Ethical Perspectives for IT | 2 | Value added
- | English | 3 | Language
- | Other language | 3 | Language
""", """
MG3CCRBCA200 | Quantitative Techniques | 4 | Core
MG3CCRBCA201 | Database Management Systems | 5 | Core
MG3CCRBCA202 | Software Engineering | 3 | Core
MG3CCRBCA203 | Design and Analysis of Algorithms | 3 | Core
MG3SECBCA200 | Python Programming | 4 | Skill
@ Professional Elective I (choose one)
MG3DSEBCA200 | Basics of Data Analytics using Spreadsheet | 3 | Elective
MG3DSEBCA201 | Feature Engineering | 3 | Elective
MG3DSEBCA202 | Web Programming I | 3 | Elective
""", """
MG4CCRBCA200 | Artificial Intelligence | 5 | Core
MG4SECBCA200 | Object Oriented Programming using Java | 5 | Skill
MG4SECBCA201 | Probability Distributions and Statistical Inference | 4 | Skill
MG4SECBCA202 | Design Thinking and Innovation | 2 | Skill
@ Value added course (choose one)
MG4VACBCA200 | Entrepreneurship and Startup Ecosystem | 2 | Value added
MG4VACBCA201 | IT and Environmental Sustainability | 2 | Value added
@ Professional Elective II (choose one)
MG4DSEBCA200 | Data Visualization | 3 | Elective
MG4DSEBCA201 | Introduction to Machine Learning | 3 | Elective
MG4DSEBCA202 | Web Programming II | 3 | Elective
""", """
MG5CCRBCA300 | Computer Networks | 3 | Core
MG5CCRBCA301 | Digital Marketing | 2 | Core
MG5VACBCA300 | Disaster Management | 2 | Value added
- MG5SECBCA300 | Internship | 4 | Internship
@ Professional Electives III, IV and V (choose three)
MG5DSEBCA300 | Introduction to Data Science | 5 | Elective
MG5DSEBCA301 | Time Series Analysis | 5 | Elective
MG5DSEBCA302 | Machine Learning | 5 | Elective
MG5DSEBCA303 | Neural Network | 5 | Elective
MG5DSEBCA304 | Digital Image Processing | 5 | Elective
MG5DSEBCA305 | Natural Language Processing | 5 | Elective
MG5DSEBCA306 | Web Development with Python - Django/Flask | 5 | Elective
MG5DSEBCA307 | Cross-Platform Application Development with Dart and Flutter | 5 | Elective
MG5DSEBCA308 | Modern Web Application Development with React.js | 5 | Elective
""", """
MG6CCRBCA300 | Generative AI | 4 | Core
MG6SECBCA300 | Software Development Lab | 4 | Lab
@ Professional Electives VI and VII (choose two)
MG6DSEBCA300 | Big Data Analytics | 5 | Elective
MG6DSEBCA301 | Exploratory Data Analysis | 5 | Elective
MG6DSEBCA302 | Deep Learning for Computer Vision | 5 | Elective
MG6DSEBCA303 | Predictive Analytics | 5 | Elective
MG6DSEBCA304 | DevOps Fundamentals with Docker and Jenkins | 5 | Elective
MG6DSEBCA305 | Web Security and Penetration Testing with Kali | 5 | Elective
"""],
    },
    "BSc Computer Science": {
        "university": MGU,
        "scheme": "BSc (Honours) Computer Science, 2024 admission onwards",
        "note": "Semesters 7 and 8 are for the four-year Honours degree. Languages and minor subjects are chosen separately.",
        "links": [
            ("Full syllabus", "https://cap.mgu.ac.in/SYLLABUS/FILEuofile24_06_24_06_07_56.pdf"),
            ("All MGU syllabuses and amendments", "https://cap.mgu.ac.in/mguugp/syllabus.jsp"),
        ],
        "semesters": ["""
MG1DSCCSC100 | Art of Computing and Problem Solving | 4 | Core
MG1MDCCSC100 | Cyber Laws and Online Safety | 3 | Multidisciplinary
MG1MDCCSC101 | Internet and Web Technologies | 3 | Multidisciplinary
""", """
MG2DSCCSC100 | Python Programming | 4 | Core
MG2MDCCSC100 | Data Visualization using Python | 3 | Multidisciplinary
MG2MDCCSC101 | Mastering Spreadsheets | 3 | Multidisciplinary
""", """
MG3DSCCSC200 | Database Management Systems | 4 | Core
MG3DSCCSC201 | Data Structures using C | 4 | Core
MG3DSCCSC202 | Python for Data Analytics | 4 | Minor for others
MG3MDCCSC200 | Cloud Computing Essentials | 3 | Multidisciplinary
MG3VACCSC200 | White Hat Hacking | 3 | Value added
@ Specialization elective (choose one)
MG3DSECSC200 | Introduction to Data Science | 4 | Elective
MG3DSECSC201 | Introduction to Mobile and Web Technologies | 4 | Elective
MG3DSECSC202 | Introduction to Embedded Systems | 4 | Elective
""", """
MG4DSCCSC200 | OOPs Concepts using Java | 4 | Core
MG4DSCCSC201 | Computer Networks | 4 | Core
MG4DSCCSC202 | Introduction to Database Management Systems | 4 | Minor for others
MG4VACCSC200 | Green Computing Techniques | 3 | Value added
- MG4INTCSC200 | Internship | 2 | Internship
@ Specialization elective (choose one)
MG4DSECSC200 | Data Mining | 4 | Elective
MG4DSECSC201 | Mobile App Development | 4 | Elective
MG4DSECSC202 | System Programming | 4 | Elective
@ Skill enhancement courses
MG4SECCSC200 | Foundations of Data Science | 3 | Skill
MG4SECCSC201 | Computer Hardware Maintenance | 3 | Skill
MG4SECCSC202 | Visualization Tools for Data Analytics | 3 | Skill
""", """
MG5DSCCSC300 | Software Engineering | 4 | Core
MG5DSCCSC301 | Operating Systems | 4 | Core
MG5SECCSC300 | Software Development Lab 1 | 3 | Lab
@ Discipline electives (choose two)
MG5DSECSC300 | Computer Security | 4 | Elective
MG5DSECSC301 | Resource Optimization Techniques | 4 | Elective
MG5DSECSC302 | Artificial Intelligence | 4 | Elective
MG5DSECSC303 | Web Designing using PHP | 4 | Elective
MG5DSECSC304 | Design Principles of User Computer Interaction | 4 | Elective
""", """
MG6DSCCSC300 | Cloud Computing | 4 | Core
MG6DSCCSC301 | Software Development Lab 2 | 4 | Lab
MG6VACCSC300 | User Centric Computing and Software Standards | 3 | Value added
@ Discipline electives (choose two)
MG6DSECSC300 | Big Data Analytics | 4 | Elective
MG6DSECSC301 | Internet of Things | 4 | Elective
MG6DSECSC302 | Understanding MP and MC Architecture | 4 | Elective
@ Skill enhancement courses
MG6SECCSC300 | Machine Learning using Python | 3 | Skill
MG6SECCSC301 | Natural Language Processing | 3 | Skill
""", """
MG7DCCCSC400 | Advanced Java Programming | 4 | Core
MG7DCCCSC401 | Advanced Database Management Systems | 4 | Core
MG7DCCCSC402 | Advanced Data Structures | 4 | Core
@ Electives
MG7DCECSC400 | Advanced Operating System Concepts | 4 | Elective
MG7DCECSC401 | Digital Image Computing | 4 | Elective
MG7DCECSC402 | Big Data Management Using R | 4 | Elective
""", """
MG8DCCCSC400 | Advanced Computer Networks | 4 | Core
MG8DCCCSC401 | Computational Research Methodology | 4 | Core
- MG8PRJCSC400 | Project or dissertation | 12 | Project
@ Electives
MG8DCECSC400 | Neural Networks and Deep Learning | 4 | Elective
MG8DCECSC401 | Pattern Recognition | 4 | Elective
MG8DCECSC402 | Generative AI | 4 | Elective
"""],
    },
    "BSc Information Technology": {
        "university": MGU,
        "scheme": "BSc Information Technology, revised curriculum 2009",
        "note": "This is an old scheme. No newer BSc IT syllabus was found on the MGU website, so check it with your college.",
        "links": [("Full syllabus", "https://www.mgu.ac.in/inc/uploads/syllabus/B_Sc%20IT.pdf")],
        "semesters": ["""
- 101(T) | English I | 4 | Language
102(T) | Mathematics | 4 | Complementary
103(T) | Introduction to Programming in C | 3 | Core
104(T) | Introduction to Computer Fundamentals | 4 | Core
105(P) | Computer Applications Lab | 2 | Lab
106(P) | Programming in C Lab | 2 | Lab
""", """
- 201(T) | English II | 4 | Language
202(T) | Probability and Statistics | 4 | Complementary
203(T) | Data Structures | 4 | Core
204(T) | Computer Organisation and Architecture | 4 | Core
205(T) | Object Oriented Programming with C++ | 3 | Core
206(P) | Programming in C++ Lab | 2 | Lab
""", """
301(T) | System Software | 4 | Core
302(T) | Operations Research | 4 | Complementary
303(T) | Visual Programming | 3 | Core
304(T) | System Analysis and Design | 4 | Core
305(T) | Database Management Systems | 3 | Core
306(P) | VB and Oracle Lab | 2 | Lab
""", """
401(T) | Design and Analysis of Algorithm | 4 | Core
402(T) | Discrete Mathematics | 4 | Complementary
403(T) | Microprocessor and its Applications | 3 | Core
404(T) | Computer Networks | 4 | Core
405(T) | Operating Systems | 4 | Core
406(P) | Microprocessor Lab | 2 | Lab
""", """
501(T) | Computer Graphics | 4 | Core
502(T) | Java Programming and Internet | 4 | Core
503(T) | E-Commerce and its Applications | 3 | Core
505(P) | Java Lab | 3 | Lab
- 506(P) | Mini Project | 3 | Project
@ Open course, 504(T) (choose one)
504(T) | Multimedia Systems | 4 | Open course
504(T) | Linux Operating Systems and Programming | 4 | Open course
504(T) | Management Information Systems | 4 | Open course
504(T) | Financial Accounting and Tally | 4 | Open course
""", """
601(T) | Web Technology | 4 | Core
602(T) | Client/Server Computing | 4 | Core
- 604(P) | General Seminar | 2 | Seminar
- 605(P) | Project and Course Viva | 4 | Project
@ Choice based core course, 603(T) (choose one)
603(T) | Network Security and Cryptography | 4 | Elective
603(T) | Data Mining | 4 | Elective
603(T) | Mobile Computing | 4 | Elective
603(T) | Bioinformatics | 4 | Elective
"""],
    },
    "BTech Computer Science": {
        "university": "APJ Abdul Kalam Technological University (KTU)",
        "scheme": "BTech Computer Science and Engineering, 2024 scheme",
        "note": "MGU has no current BTech syllabus on its website, so this is the KTU scheme. "
                "Minor and Honours courses are not listed.",
        "links": [
            ("KTU BTech curriculum 2024", "https://www.cetkr.ac.in/uploads/KTU_B.%20Tech_%20Curriculum_%202024.pdf"),
            ("Computer Science subjects (KTU Notes)", "https://ktunotes.in/curriculum/2024/cse/"),
        ],
        "semesters": ["""
GAMAT101 | Mathematics for Information Science 1 | 3 | Core
GMEST103 | Engineering Graphics and Computer Aided Drawing | 3 | Core
GXEST104 | Introduction to Electrical and Electronics Engineering | 4 | Core
UCEST105 | Algorithmic Thinking with Python | 4 | Core
GXESL106 | Basic Electrical and Electronics Engineering Workshop | 1 | Lab
- UCSEM129 | Digital 101 (NASSCOM online course) | - | Skill
@ Science (one in semester 1, the other in semester 2)
GAPHT121 | Physics for Information Science | 4 | Core
GXCYT122 | Chemistry for Information Science | 4 | Core
@ One in semester 1, the other in semester 2
UCHWT127 | Health and Wellness | 1 | Humanities
UCHUT128 | Life Skills and Professional Communication | 1 | Humanities
""", """
GAMAT201 | Mathematics for Information Science 2 | 3 | Core
GXEST203 | Foundations of Computing: From Hardware Essentials to Web Design | 3 | Core
GXEST204 | Programming in C | 4 | Core
PCCST205 | Discrete Mathematics | 4 | Core
UCEST206 | Engineering Entrepreneurship and IPR | 3 | Core
GXESL208 | IT Workshop | 1 | Lab
- UCSEM129 | Digital 101 (NASSCOM online course) | 1 | Skill
@ Science (one in semester 1, the other in semester 2)
GAPHT121 | Physics for Information Science | 4 | Core
GXCYT122 | Chemistry for Information Science | 4 | Core
@ One in semester 1, the other in semester 2
UCHWT127 | Health and Wellness | 1 | Humanities
UCHUT128 | Life Skills and Professional Communication | 1 | Humanities
""", """
GAMAT301 | Mathematics for Information Science 3 | 3 | Core
PCCST302 | Theory of Computation | 4 | Core
PCCST303 | Data Structures and Algorithms | 4 | Core
PBCST304 | Object Oriented Programming | 4 | Core
GAEST305 | Digital Electronics and Logic Design | 4 | Core
PCCSL307 | Data Structures Lab | 2 | Lab
PCCSL308 | Digital Lab | 2 | Lab
@ One in semester 3, the other in semester 4
UCHUT346 | Economics for Engineers | 2 | Humanities
UCHUT347 | Engineering Ethics and Sustainable Development | 2 | Humanities
""", """
GAMAT401 | Mathematics for Information Science 4 | 3 | Core
PCCST402 | Database Management Systems | 4 | Core
PCCST403 | Operating Systems | 4 | Core
PBCST404 | Computer Organization and Architecture | 4 | Core
PCCSL407 | Operating Systems Lab | 2 | Lab
PCCSL408 | DBMS Lab | 2 | Lab
@ One in semester 3, the other in semester 4
UCHUT346 | Economics for Engineers | 2 | Humanities
UCHUT347 | Engineering Ethics and Sustainable Development | 2 | Humanities
@ Program Elective 1 (choose one)
PECST411 | Software Engineering | 3 | Elective
PECST412 | Pattern Recognition | 3 | Elective
PECST413 | Functional Programming | 3 | Elective
PECST414 | Coding Theory | 3 | Elective
PECST415 | VLSI Design | 3 or 5 | Elective
PECST416 | Signals and Systems | 3 | Elective
PECST417 | Soft Computing | 3 | Elective
PECST418 | Computational Geometry | 3 | Elective
PECST419 | Cyber Ethics, Privacy and Legal Issues | 3 | Elective
PECST495 | Advanced Data Structures | 3 or 5 | Elective
""", """
PCCST501 | Computer Networks | 4 | Core
PCCST502 | Design and Analysis of Algorithms | 4 | Core
PCCST503 | Machine Learning | 3 | Core
PBCST504 | Microcontrollers | 4 | Core
PCCSL507 | Networks Lab | 2 | Lab
PCCSL508 | Machine Learning Lab | 2 | Lab
- UCHUM506 | Constitution of India (online course) | 1 | Humanities
@ Program Elective 2 (choose one)
PECST521 | Software Project Management | 3 | Elective
PECST522 | Artificial Intelligence | 3 | Elective
PECST523 | Data Analytics | 3 | Elective
PECST524 | Data Compression | 3 | Elective
PECST525 | Data Mining | 3 or 5 | Elective
PECST526 | Digital Signal Processing | 3 | Elective
PECST527 | Computer Graphics and Multimedia | 3 | Elective
PECST528 | Advanced Computer Architectures | 3 | Elective
PECST595 | Advanced Graph Algorithms | 3 or 5 | Elective
""", """
PCCST601 | Compiler Design | 4 | Core
PCCST602 | Advanced Computing Systems | 3 | Core
PBCST604 | Fundamentals of Cyber Security | 4 | Core
GAEST605 | Design Thinking and Product Development | 2 | Core
PCCSL607 | Systems Lab | 2 | Lab
- PCCSP608 | Mini Project: Socially Relevant Project | 2 | Project
- OECST61N | Open Elective 1, from another department | 3 | Open elective
@ Program Elective 3 (choose one)
PECST631 | Software Testing | 3 | Elective
PECST632 | Deep Learning | 3 | Elective
PECST633 | Wireless and Mobile Computing | 3 | Elective
PECST634 | Advanced Database Systems | 3 | Elective
PECST635 | Cloud Computing | 3 or 5 | Elective
PECST636 | Digital Image Processing | 3 | Elective
PECST637 | Fundamentals of Cryptography | 3 | Elective
PECST638 | Quantum Computing | 3 | Elective
PECST639 | Randomized Algorithms | 3 | Elective
PECST695 | Mobile Application Development | 3 or 5 | Elective
""", """
- PCCSS705 | Seminar | 2 | Seminar
- PCCSP706 | Major Project or Internship | 4 | Project
- OECST72N | Open Elective 2, from another department | 3 | Open elective
- UEHUT704 | Humanities elective | 2 | Humanities
@ Program Elective 4 (choose one)
PECST741 | Formal Methods in Software Engineering | 3 | Elective
PECST742 | Web Programming | 3 | Elective
PECST743 | Bioinformatics | 3 | Elective
PECST744 | Information Security | 3 | Elective
PECST745 | Computer Vision | 3 or 5 | Elective
PECST746 | Embedded Systems | 3 | Elective
PECST747 | Blockchain and Cryptocurrencies | 3 | Elective
PECST748 | Realtime Systems | 3 | Elective
PECST749 | Approximation Algorithms | 5 | Elective
PECST795 | Topics in Theoretical Computer Science | 3 or 5 | Elective
@ Program Elective 5 (choose one)
PECST751 | Advanced Computer Networks | 3 | Elective
PECST752 | Responsible Artificial Intelligence | 3 | Elective
PECST753 | Fuzzy Systems | 3 | Elective
PECST754 | Digital Forensics | 3 | Elective
PECST755 | Internet of Things | 3 or 5 | Elective
PECST756 | Game Theory and Mechanism Design | 3 | Elective
PECST757 | High Performance Computing | 3 | Elective
PECST758 | Programming Languages | 3 | Elective
PECST759 | Parallel Algorithms | 3 | Elective
PECST785 | Algorithms for Data Science | 3 or 5 | Elective
""", """
UEHUT803 | Organizational Behavior and Business Communication | 1 | Humanities
- PCCSP806 | Major Project or Internship | 4 | Project
- OECST83N | Open Elective 3, from another department | 3 | Open elective
@ Program Elective 6 (choose one)
PECST861 | Software Architectures | 3 | Elective
PECST862 | Natural Language Processing | 3 | Elective
PECST863 | Topics in Security | 3 | Elective
PECST864 | Computational Complexity | 3 | Elective
PECST865 | Next Generation Interaction Design | 3 or 5 | Elective
PECST866 | Speech and Audio Processing | 3 | Elective
PECST867 | Storage Systems | 3 | Elective
PECST868 | Prompt Engineering | 3 | Elective
PECST869 | Computational Number Theory | 3 | Elective
"""],
    },
    "MCA": {
        "university": MGU,
        "scheme": "MCA (2 years), 2020 admission onwards",
        "note": "No newer MCA scheme for affiliated colleges was found.",
        "links": [("Full syllabus", "https://www.mgu.ac.in/uploads/2021/09/MCA-2020-REGNupdated-on-16.9.2021-3.pdf")],
        "semesters": ["""
MCACT101 | Mathematical and Statistical Foundation for Computer Applications | 4 | Core
MCACT102 | Digital Logic and Computer Organization | 4 | Core
MCACT103 | Structured Programming in C | 4 | Core
MCACT104 | Software Engineering and Object Oriented Modeling | 4 | Core
MCACT105 | Database Technology and NoSQL | 4 | Core
MCACP106 | Database Technology Lab (MySQL and MongoDB) | 2 | Lab
MCACP107 | Software Development Lab I (C Programming) | 2 | Lab
- MCACT108 | Employability Skill Training, Phase 1 | 1 | Skill
""", """
MCACT201 | Optimization Techniques for Computer Applications | 4 | Core
MCACT202 | Data Structures and Algorithm Analysis | 4 | Core
MCACT203 | Computer Networking with TCP/IP | 4 | Core
MCACT204 | Data Science and Big Data Analysis | 4 | Core
MCACP205 | Object Oriented Lab (Java Lab) | 3 | Lab
MCACP206 | Software Development Lab II (PHP) | 2 | Lab
MCACP207 | Data Structures Lab using C | 2 | Lab
""", """
MCACT301 | Machine Learning Techniques | 4 | Core
MCACT302 | Cyber Forensics | 4 | Core
MCACT305 | Python Programming for Data Science | 2 | Core
MCACP306 | Advanced Operating System Lab using Linux | 2 | Lab
- MCACP307 | Mini Project | 2 | Project
- MCACT308 | Employability Skill Training, Phase 2 | 1 | Skill
@ Elective 1 (choose one)
MCA303_ET1 | Artificial Intelligence | 4 | Elective
MCA303_ET2 | Enterprise Resource Planning | 4 | Elective
MCA303_ET3 | Computer Graphics and Multimedia | 4 | Elective
MCA303_ET4 | Digital Image Processing | 4 | Elective
@ Elective 2 (choose one)
MCA304_ET1 | Cloud Computing | 4 | Elective
MCA304_ET2 | Cryptography and Network Security | 4 | Elective
MCA304_ET3 | Business Management and Information System | 4 | Elective
MCA304_ET4 | Internet of Things | 4 | Elective
""", """
- MCACS401 | Seminar | 2 | Seminar
- MCACP402 | Main Project | 12 | Project
- MCACV403 | Course Viva | 5 | Viva
"""],
    },
    "MSc Computer Science": {
        "university": MGU,
        "scheme": "MSc Computer Science, PGCSS 2019 (2019 admission onwards)",
        "note": "No newer MSc scheme for affiliated colleges was found. Electives come from one of three groups: "
                "A (security), B (data analytics) or C (soft computing).",
        "links": [("Full syllabus", "https://www.mgu.ac.in/uploads/2019/06/MSc-PROGRAMME_CS_2019.pdf")],
        "semesters": ["""
CA500101 | Computational Mathematics | 4 | Core
CA010101 | Advanced Web Technology | 4 | Core
CA010102 | Operating Systems | 4 | Core
CA500102 | Advanced Java Programming | 3 | Core
CA010103 | Lab I (Java and PHP) | 4 | Lab
""", """
CA500201 | Advanced Data Structures | 4 | Core
CA010201 | Computer Networks | 4 | Core
CA010202 | Research Methodology and Technical Writing | 3 | Core
CA500202 | Database Management System and SQL | 4 | Core
CA010203 | Lab II (Data Structures using Java, SQL) | 4 | Lab
""", """
CA010301 | Digital Image Processing | 4 | Core
CA010302 | Python Programming | 4 | Core
CA500301 | Software Engineering | 4 | Core
CA010303 | Lab III (Digital Image Processing using Python) | 2 | Lab
- CA010304 | Mini Project using IoT | 2 | Project
@ Elective I (from your group)
CA800301 | Introduction to Cyber Security | 4 | Elective A
CA810301 | Statistical Computing for Data Analytics | 4 | Elective B
CA820301 | Soft Computing | 4 | Elective C
""", """
CA010401 | Data Mining | 4 | Core
- CA010402 | Main Project | 8 | Project
- CA010403 | Course Viva | 2 | Viva
@ Electives II and III (from your group)
CA800402 | Applied Cryptography | 4 | Elective A
CA800403 | Ethical Hacking | 4 | Elective A
CA810402 | Big Data Management Using R | 4 | Elective B
CA810403 | Data Analytics | 4 | Elective B
CA820402 | Advanced Python Programming | 4 | Elective C
CA820403 | Pattern Recognition | 4 | Elective C
"""],
    },
}


def _read(text: str) -> list[dict]:
    """One semester's lines as entries."""
    entries, group = [], None
    for line in text.strip().splitlines():
        if line.startswith("@"):
            group = line[1:].strip()
            continue
        code, name, credits, kind = (part.strip() for part in line.split("|"))
        listed_only = code.startswith("-")
        entries.append({
            "code": code.lstrip("- "), "name": name, "credits": "" if credits == "-" else credits,
            "kind": kind, "group": group, "is_subject": not listed_only,
        })
    return entries


SYLLABUS = {
    course: {**scheme, "semesters": [_read(text) for text in scheme["semesters"]]} for course, scheme in SCHEMES.items()
}


def add_missing(conn) -> int:
    """Adds the courses, semesters and subjects that aren't there yet. Nothing already there is changed."""
    added = 0
    for name, scheme in SYLLABUS.items():
        semesters = scheme["semesters"]
        course = conn.execute("SELECT id FROM courses WHERE lower(name) = lower(%s)", (name,)).fetchone()
        if course:
            conn.execute("UPDATE courses SET semesters = greatest(semesters, %s) WHERE id = %s", (len(semesters), course["id"]))
        else:
            course = conn.execute(
                "INSERT INTO courses (name, semesters) VALUES (%s, %s) RETURNING id", (name, len(semesters))
            ).fetchone()
        for semester, entries in enumerate(semesters, 1):
            for entry in entries:
                if entry["is_subject"]:
                    added += conn.execute(
                        """INSERT INTO subjects (course_id, semester, name) SELECT %(course)s, %(semester)s, %(name)s
                           WHERE NOT EXISTS (SELECT 1 FROM subjects WHERE course_id = %(course)s
                                             AND semester = %(semester)s AND lower(name) = lower(%(name)s))""",
                        {"course": course["id"], "semester": semester, "name": entry["name"]},
                    ).rowcount
    return added


if __name__ == "__main__":
    with connect() as connection:
        print(f"Subjects added: {add_missing(connection)}")
